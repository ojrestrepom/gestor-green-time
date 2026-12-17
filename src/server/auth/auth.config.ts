import { APIError, createAuthMiddleware } from "better-auth/api";
import { passwordSchema, emailSchema, firstNameSchema, lastNameSchema } from "../../validators/common.validation";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { eq } from "drizzle-orm";
import { users } from "../db/schema";
import { credentialFields, credentialStatus, sessionLifetimeSeconds, type SessionDb } from "./session";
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

function createAuthConfig(
  db: SessionDb,
  mode: "public" | "provisioning" | "login",
  env: NodeJS.Dict<string>,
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
        const allowed = mode === "login" ? path === "/sign-in/email"
          : mode === "provisioning" ? path === "/sign-up/email"
          : ["/get-session", "/sign-out", "/sign-up/email"].includes(path);
        if (path === "/sign-up/email" || body?.newPassword !== undefined) {
          const password = path === "/sign-up/email" ? body?.password : body.newPassword;
          if (!passwordSchema.safeParse(password).success) {
            throw new APIError("BAD_REQUEST", {
              code: "INVALID_PASSWORD_LENGTH",
              message: "La contraseña debe tener de 15 a 128 puntos de código Unicode.",
            });
          }
        }
        if (!allowed) {
          throw new APIError("FORBIDDEN", { code: "OPERATION_NOT_ALLOWED", message: "Operación no permitida." });
        }
      }),
    },
    databaseHooks: {
      session: {
        create: {
          async before(session) {
            const [user] = await db.select(credentialFields).from(users)
              .where(eq(users.id, session.userId)).for("update");
            if (mode !== "login" || !user || credentialStatus(user) === "DENIED") {
              throw new APIError("UNAUTHORIZED", {
                code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password",
              });
            }
          },
        },
      },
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
    user: { additionalFields: getUserFields(mode === "login" ? "public" : mode) },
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
      expiresIn: sessionLifetimeSeconds,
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

export function createAuthInstances(db: SessionDb, env: NodeJS.Dict<string>) {
  const auth = betterAuth(createAuthConfig(db, "public", env));
  const provisioning = betterAuth(createAuthConfig(db, "provisioning", env));
  async function signIn(body: { email: string; password: string; rememberMe?: boolean }, headers?: Headers) {
    return db.transaction(async (tx) => {
      const login = betterAuth(createAuthConfig(tx, "login", env));
      const result = await login.api.signInEmail({ body, headers, returnHeaders: true });
      const [updated] = await tx.update(users).set({ lastLoginAt: new Date() })
        .where(eq(users.id, result.response.user.id)).returning(credentialFields);
      if (!updated || credentialStatus(updated) === "DENIED") {
        throw new APIError("UNAUTHORIZED", {
          code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password",
        });
      }
      return result.headers;
    });
  }

  return { auth, signIn, provision: provisioning.api.signUpEmail };
}
