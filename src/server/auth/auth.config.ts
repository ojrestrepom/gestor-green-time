import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import type { BetterAuthOptions } from "better-auth";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { getBetterAuthSecret, getBetterAuthUrl } from "../env";

export function createAuthConfig<T extends Record<string, unknown>>(
  db: NodePgDatabase<T>,
  mode: "public" | "provisioning" = "public",
) {
  const baseURL = getBetterAuthUrl();

  return {
    baseURL,
    secret: getBetterAuthSecret(),
    trustedOrigins: [baseURL],
    database: drizzleAdapter(db, {
      provider: "pg",
      usePlural: true,
      transaction: true,
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: mode !== "provisioning",
      autoSignIn: false,
      minPasswordLength: 15,
      maxPasswordLength: 128,
      requireEmailVerification: false,
      revokeSessionsOnPasswordReset: true,
    },
    session: {
      storeSessionInDatabase: true,
      expiresIn: 24 * 60 * 60,
      disableSessionRefresh: true,
      cookieCache: { enabled: false },
    },
    rateLimit: { enabled: true, storage: "database" },
    advanced: {
      database: { generateId: "uuid" },
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
      useSecureCookies: baseURL.startsWith("https://"),
      disableCSRFCheck: false,
      disableOriginCheck: false,
      trustedProxyHeaders: false,
      // Sin un proxy verificado, Better Auth comparte el contador por ruta.
      ipAddress: { ipAddressHeaders: [] },
    },
  } satisfies BetterAuthOptions;
}
