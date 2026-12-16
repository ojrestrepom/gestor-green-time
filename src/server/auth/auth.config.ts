import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import type { BetterAuthOptions } from "better-auth";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type * as schema from "../db/schema";
import { getBetterAuthSecret, getBetterAuthUrl } from "../env";

export function getUserFields(mode: "public" | "provisioning") {
  const privateInput = mode === "provisioning";
  const actor = {
    type: "string",
    required: false,
    input: false,
    returned: false,
    references: { model: "user", field: "id", onDelete: "restrict" },
  } as const;

  return {
    firstName: { type: "string", required: true, input: privateInput },
    lastName: { type: "string", required: true, input: privateInput },
    phone: { type: "string", required: false, input: privateInput, returned: false },
    jobTitle: { type: "string", required: false, input: privateInput, returned: false },
    isActive: { type: "boolean", required: true, defaultValue: false, input: false },
    lastLoginAt: { type: "date", required: false, input: false, returned: false },
    mustChangePassword: { type: "boolean", required: true, defaultValue: true, input: false },
    temporaryPasswordExpiresAt: { type: "date", required: false, input: false, returned: false },
    createdBy: actor,
    updatedBy: actor,
  } as const;
}

export function createAuthConfig(
  db: NodePgDatabase<typeof schema>,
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
    user: { additionalFields: getUserFields(mode) },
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
