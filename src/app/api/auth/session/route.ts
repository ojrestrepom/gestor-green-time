import { db } from "@/server/db";
import { authError, authSuccess, rejectCrossSite } from "@/server/auth/auth-http";
import { createAuthLimiter } from "@/server/auth/rate-limit";
import { sessionProfile } from "@/server/auth/auth";
import { AppError } from "@/server/errors/app-error";

export async function GET(request: Request) {
  try {
    rejectCrossSite(request);
    const limiter = createAuthLimiter(db, process.env, "session");
    await limiter.beforeRequest();
    if (new URL(request.url).search) throw new AppError("No se admiten parámetros.", 400, "VALIDATION_ERROR");
    return authSuccess(await sessionProfile(request.headers));
  } catch (error) {
    return authError(error);
  }
}
