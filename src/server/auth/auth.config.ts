import { APIError, createAuthMiddleware } from "better-auth/api";
import { passwordSchema, emailSchema, firstNameSchema, lastNameSchema } from "../../validators/common.validation";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth, type BetterAuthOptions } from "better-auth";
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
  env: NodeJS.Dict<string> = process.env,
) {
  const baseURL = getBetterAuthUrl(env);

  return {
    baseURL,
    secret: getBetterAuthSecret(env),
    logger: { level: "error", log: () => console.error("Error interno de Better Auth.") },
    trustedOrigins: [baseURL],
    database: drizzleAdapter(db, {
      provider: "pg",
      usePlural: true,
      transaction: true,
    }),
    hooks: {
      before: createAuthMiddleware(async ({ path, body }) => {
        // Las rutas de cambio, establecimiento y restablecimiento usan newPassword.
        if (path !== "/sign-up/email" && body?.newPassword === undefined) return;
        const password = path === "/sign-up/email" ? body?.password : body.newPassword;
        if (!passwordSchema.safeParse(password).success) {
          throw new APIError("BAD_REQUEST", {
            code: "INVALID_PASSWORD_LENGTH",
            message: "La contraseña debe tener de 15 a 128 puntos de código Unicode.",
          });
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          async before(user) {
            const firstName = firstNameSchema.parse(user.firstName);
            const lastName = lastNameSchema.parse(user.lastName);
            return { data: {
              ...user, firstName, lastName,
              email: emailSchema.parse(user.email),
              name: firstName + " " + lastName,
            } };
          },
        },
      },
    },
    user: { additionalFields: getUserFields(mode) },
    emailAndPassword: {
      enabled: true,
      disableSignUp: mode !== "provisioning",
      autoSignIn: false,
      minPasswordLength: 15,
      // Better Auth mide unidades UTF-16. El hook limita a 128 puntos de código.
      maxPasswordLength: 256,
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

export function createAuthInstances(db: NodePgDatabase<typeof schema>, env: NodeJS.Dict<string>) {
  const auth = betterAuth(createAuthConfig(db, "public", env));
  const provisioning = betterAuth(createAuthConfig(db, "provisioning", env));
  return { auth, provision: provisioning.api.signUpEmail };
}
