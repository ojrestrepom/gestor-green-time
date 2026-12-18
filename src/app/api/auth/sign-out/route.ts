import { db } from "@/server/db";
import { authError, authSuccess, requireAuthOrigin } from "@/server/auth/auth-http";
import { createAuthLimiter, RateLimitError } from "@/server/auth/rate-limit";
import { attachCookies, clearedResponse, readSignedToken, revokePresentedToken, signOut } from "@/server/auth/auth";
import { AppError } from "@/server/errors/app-error";

// Next puede entregar un stream incluso cuando el POST está vacío.
async function hasContent(request: Request) {
  if (!request.body) return false;
  const reader = request.body.getReader();
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) return false;
      if (chunk.value.byteLength) {
        void reader.cancel().catch(() => {});
        return true;
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  try {
    requireAuthOrigin(request);
    const limiter = createAuthLimiter(db, process.env, "sign-out");
    const blocked = await limiter.beforeRequest().catch(error => {
      if (!(error instanceof RateLimitError)) throw error;
      return error;
    });
    if (new URL(request.url).search || Number(request.headers.get("content-length")) !== 0 ||
        await hasContent(request)) {
      throw new AppError("No se admiten parámetros ni cuerpo.", 400, "VALIDATION_ERROR");
    }
    const response = authSuccess({ authenticated: false });
    if (!blocked) return await attachCookies(response, await signOut(request.headers));
    const token = await readSignedToken(request.headers);
    if (!token) throw blocked;
    await limiter.forRevocation(token);
    await clearedResponse(response);
    try {
      if (await revokePresentedToken(token)) return response;
    } catch {
      throw new AppError("Servicio no disponible.", 503, "SERVICE_UNAVAILABLE");
    }
    throw blocked;
  } catch (error) {
    return authError(error);
  }
}
