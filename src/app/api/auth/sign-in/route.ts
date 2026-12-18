import { db } from "@/server/db";
import { authError, authSuccess, requireAuthOrigin, readAuthJson, signInError } from "@/server/auth/auth-http";
import { createAuthLimiter } from "@/server/auth/rate-limit";
import { signInSchema } from "@/validators/auth.validation";
import { attachCookies, signIn } from "@/server/auth/auth";

export async function POST(request: Request) {
  try {
    requireAuthOrigin(request);
    const limiter = createAuthLimiter(db, process.env, "sign-in");
    await limiter.beforeRequest();
    const input = signInSchema.parse(await readAuthJson(request));
    await limiter.forIdentity({ email: input.email });
    const response = authSuccess({ authenticated: true });
    return await attachCookies(response, await signIn(input));
  } catch (error) {
    return authError(signInError(error));
  }
}
