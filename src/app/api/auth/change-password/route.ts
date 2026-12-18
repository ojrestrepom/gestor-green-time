import { db } from "@/server/db";
import { authError, authSuccess, requireAuthOrigin, readAuthJson } from "@/server/auth/auth-http";
import { createAuthLimiter } from "@/server/auth/rate-limit";
import { clearedResponse, getAccess } from "@/server/auth/auth";
import { changePasswordWithDatabase } from "@/server/services/password.service";
import { changePasswordSchema } from "@/validators/password.validation";

export async function POST(request: Request) {
  try {
    requireAuthOrigin(request);
    const limiter = createAuthLimiter(db, process.env, "change-password");
    await limiter.beforeRequest();
    const input = changePasswordSchema.parse(await readAuthJson(request));
    const access = await getAccess(request.headers);
    await limiter.forIdentity({ access });
    if (!("userId" in access)) throw new Error("Identidad no confirmada.");
    const response = await clearedResponse(authSuccess({ reauthenticationRequired: true }));
    await changePasswordWithDatabase(db, process.env, request.headers, input, access);
    return response;
  } catch (error) {
    return authError(error);
  }
}
