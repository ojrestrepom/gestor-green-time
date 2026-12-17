import "server-only";

import { verifyPassword } from "better-auth/crypto";
import { NodePgTransaction } from "drizzle-orm/node-postgres";
import { ERROR_STATUS } from "../../constants/error.constants";
import { provisionUserSchema, type ProvisionUserInput } from "../../validators/user.validation";
import { AppError } from "../errors/app-error";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { passwordSchema, emailSchema, firstNameSchema, lastNameSchema } from "../../validators/common.validation";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { eq } from "drizzle-orm";
import { accounts, users } from "../db/schema";
import { lockLoginIdentity } from "./credentials";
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
  async function signIn(body: { email: string; password: string; rememberMe?: boolean }, headers?: Headers) {
    return db.transaction(async (tx) => {
      const input = { ...body };
      const lockedId = await lockLoginIdentity(tx, input.email);
      const login = betterAuth(createAuthConfig(tx, "login", env));
      const result = await login.api.signInEmail({ body: input, headers, returnHeaders: true });
      if (result.response.user.id !== lockedId) {
        throw new APIError("UNAUTHORIZED", {
          code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password",
        });
      }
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

  return { auth, signIn };
}

type ProvisionTransaction = Parameters<Parameters<SessionDb["transaction"]>[0]>[0];

function assertTransaction(value: unknown): asserts value is ProvisionTransaction {
  if (!(value instanceof NodePgTransaction)) throw new TypeError("El alta requiere una transacción.");
}

function duplicateEmail() {
  return new AppError("El correo electrónico ya está registrado.", ERROR_STATUS.CONFLICT, "CONFLICT");
}

export async function provisionUser(
  tx: ProvisionTransaction,
  input: ProvisionUserInput,
  temporaryPassword: string,
  env: NodeJS.Dict<string>,
) {
  assertTransaction(tx);
  const data = provisionUserSchema.safeParse(input);
  if (!data.success || !passwordSchema.safeParse(temporaryPassword).success) {
    throw new AppError("Datos de aprovisionamiento inválidos.", ERROR_STATUS.VALIDATION_ERROR, "VALIDATION_ERROR");
  }
  const profile = data.data;
  const matches = eq(users.email, profile.email);
  const exists = async () => (await tx.select({ id: users.id }).from(users).where(matches)).length > 0;
  if (await exists()) throw duplicateEmail();

  // El punto de guardado incluye las comprobaciones posteriores al registro.
  const ambiguous = new Error("No se pudo confirmar la nueva identidad y su credencial.");
  try {
    return await tx.transaction(async nested => {
      const privateAuth = betterAuth(createAuthConfig(nested, "provisioning", env));
      const { response, headers } = await privateAuth.api.signUpEmail({
        body: { ...profile, password: temporaryPassword }, returnHeaders: true,
      });
      if (response.token !== null || headers.has("set-cookie")) throw ambiguous;

      const rows = await nested.select({
        id: users.id, email: users.email, name: users.name, firstName: users.firstName,
        lastName: users.lastName, phone: users.phone, jobTitle: users.jobTitle,
        isActive: users.isActive, mustChangePassword: users.mustChangePassword,
        emailVerified: users.emailVerified, lastLoginAt: users.lastLoginAt,
        expires: users.temporaryPasswordExpiresAt, accountId: accounts.accountId,
        provider: accounts.providerId, hash: accounts.password,
      }).from(users).leftJoin(accounts, eq(accounts.userId, users.id)).where(matches);
      const row = rows[0];
      if (rows.length !== 1 || row.id !== response.user.id || row.email !== response.user.email ||
          row.name !== profile.name || row.firstName !== profile.firstName || row.lastName !== profile.lastName ||
          row.phone !== (profile.phone ?? null) || row.jobTitle !== (profile.jobTitle ?? null) ||
          row.isActive || !row.mustChangePassword || row.emailVerified || row.lastLoginAt || row.expires ||
          row.provider !== "credential" || row.accountId !== row.id || !row.hash ||
          row.hash === temporaryPassword || !await verifyPassword({ password: temporaryPassword, hash: row.hash })) {
        throw ambiguous;
      }
      const { id, firstName, lastName, email, phone, jobTitle } = row;
      return { id, firstName, lastName, email, phone, jobTitle, isActive: false as const };
    });
  } catch (error) {
    // Better Auth puede ocultar el UNIQUE tras FAILED_TO_CREATE_USER o devolver un usuario sintético.
    // Tras revertir el punto de guardado, una fila visible ya no puede ser la de este intento.
    if ((error === ambiguous || (error instanceof APIError && error.body?.code === "FAILED_TO_CREATE_USER"))
        && await exists()) throw duplicateEmail();
    throw error;
  }
}
