import "server-only";

import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { eq, inArray, sql } from "drizzle-orm";
import { NodePgTransaction } from "drizzle-orm/node-postgres";
import { ERROR_STATUS, SERVER_MESSAGES } from "../../constants/error.constants";
import { emailSchema, uuidSchema } from "../../validators/common.validation";
import { rateLimits } from "../db/schema";
import { getBetterAuthSecret } from "../env";
import { AppError } from "../errors/app-error";
import { handleValidationError } from "../errors/validation-error";
import type { RoleCommand } from "../../validators/role.validation";
import type { UserCommand } from "../../validators/user.validation";
import type { SessionAccess, SessionDb } from "./session";

export const authLimits = {
  "sign-in": { seconds: 300, global: 100, ip: 30, account: 5 },
  "change-password": { seconds: 900, global: 100, ip: 30, user: 5 },
  session: { seconds: 60, global: 600, ip: 120 },
  "sign-out": { seconds: 60, global: 120, ip: 30 },
} as const;

export const revocationLimits = { seconds: 60, global: 30, session: 3 } as const;

type Operation = keyof typeof authLimits;
type Dimension = "global" | "ip" | "account" | "user" | "reserve" | "session";
type Counter = { key: string; max: number };
const prefix = "ggt:v1:";

export class RateLimitError extends AppError {
  constructor(readonly retryAfter: number) {
    super("Demasiadas solicitudes. Intente nuevamente más tarde.",
      ERROR_STATUS.RATE_LIMIT_EXCEEDED, "RATE_LIMIT_EXCEEDED");
  }
}

function unavailable(): never {
  throw new AppError(SERVER_MESSAGES.SERVICE_UNAVAILABLE, ERROR_STATUS.SERVICE_UNAVAILABLE, "SERVICE_UNAVAILABLE");
}

export function normalizeTrustedIp(value: string) {
  if (typeof value !== "string" || value.includes("%")) unavailable();
  const family = isIP(value);
  if (family === 4) return value;
  if (family !== 6) unavailable();
  const normalized = new URL("http://[" + value + "]/").hostname.slice(1, -1);
  const mapped = /^::ffff:([a-f0-9]+):([a-f0-9]+)$/.exec(normalized);
  if (!mapped) return normalized;
  const high = parseInt(mapped[1], 16);
  const low = parseInt(mapped[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}

export function counterKey(
  env: NodeJS.Dict<string>, operation: Operation, dimension: Dimension, value = "",
) {
  try {
    const key = createHmac("sha256", getBetterAuthSecret(env)).update("green-time/rate-limit/v1").digest();
    const domain = prefix + operation + ":" + dimension + ":";
    return domain + createHmac("sha256", key).update(domain).update(value).digest("hex");
  } catch {
    unavailable();
  }
}

export function retrySeconds(now: number, ...deadlines: number[]) {
  return Math.max(1, Math.ceil((Math.max(...deadlines) - now) / 1000));
}

async function databaseTime(tx: SessionDb) {
  const result = await tx.execute(sql`select floor(extract(epoch from clock_timestamp()) * 1000)::bigint as ms`);
  const now = Number(result.rows[0].ms);
  if (!Number.isSafeInteger(now)) unavailable();
  return now;
}

// La fila principal serializa también la primera inserción de una IP de esta operación.
// No crear IP nuevas cuando el presupuesto global ya está agotado.
async function consume(db: SessionDb, seconds: number, main: Counter, ip?: Counter) {
  if (db instanceof NodePgTransaction) throw new TypeError("Se requiere una conexión raíz para contabilizar.");
  let retry: number | null;
  try {
    retry = await db.transaction(async tx => {
      const [primary] = await tx.insert(rateLimits).values({ key: main.key, count: 0, lastRequest: 0 })
        .onConflictDoUpdate({ target: rateLimits.key, set: { count: sql`${rateLimits.count}` } }).returning();
      const [secondary] = ip ? await tx.select().from(rateLimits)
        .where(eq(rateLimits.key, ip.key)).for("update") : [];
      // Leer el reloj después de todas las esperas. last_request propio es el fin exclusivo.
      const now = await databaseTime(tx);
      const blocked: number[] = [];
      async function step(rule: Counter, row?: typeof rateLimits.$inferSelect) {
        if (row && (!Number.isSafeInteger(row.lastRequest) || row.count < 0)) unavailable();
        const active = row && now < row.lastRequest;
        if (active && row.count >= rule.max) {
          blocked.push(row.lastRequest);
          return;
        }
        if (blocked.length) return;
        const values = {
          count: active ? row.count + 1 : 1,
          lastRequest: active ? row.lastRequest : now + seconds * 1000,
        };
        if (row) await tx.update(rateLimits).set(values).where(eq(rateLimits.id, row.id));
        else await tx.insert(rateLimits).values({ ...values, key: rule.key });
      }
      await step(main, primary);
      if (ip) await step(ip, secondary);
      return blocked.length ? retrySeconds(now, ...blocked) : null;
    }, { isolationLevel: "read committed" });
  } catch {
    unavailable();
  }
  // Un 429 de IP conserva el consumo global. No mantener bloqueos durante la operación empresarial.
  if (retry !== null) throw new RateLimitError(retry);
}

// Presupuestos independientes por operación, sin consumir la cuota del inicio o del cambio personal.
export function userRequestLimit(env: NodeJS.Dict<string>, action: UserCommand["action"]) {
  return administrationLimit(env, "users", action);
}

export function roleRequestLimit(env: NodeJS.Dict<string>, action: RoleCommand["action"]) {
  return administrationLimit(env, "roles", action);
}

export function catalogRequestLimit(env: NodeJS.Dict<string>, action: string) {
  return administrationLimit(env, "catalogs", action);
}

export function productRequestLimit(env: NodeJS.Dict<string>, action: string) {
  return administrationLimit(env, "products", action);
}

export function inventoryRequestLimit(env: NodeJS.Dict<string>, action: string, scope:"inventory"|"adjustments"|"transfers"="inventory") {
  return administrationLimit(env, scope, action);
}

function administrationLimit(env: NodeJS.Dict<string>, scope: "users" | "roles" | "catalogs" | "products" | "inventory" | "adjustments" | "transfers", action: string) {
  const operation = ["list", "detail", "export", "bom-list", "products"].includes(action) ? "session" : "change-password";
  const { seconds, global } = authLimits[operation];
  const key = counterKey(env, operation, "global", scope + ":" + action);
  return { key, check: (db: SessionDb) => consume(db, seconds, { key, max: global }) };
}

type Identity = { email: string } | { access: SessionAccess };

// Crear una vez por solicitud. trustedIp solo puede proceder de infraestructura verificada.
export function createAuthLimiter(
  db: SessionDb, env: NodeJS.Dict<string>, operation: Operation, trustedIp?: string,
) {
  const policy = authLimits[operation];
  const key = (dimension: Dimension, value?: string) => counterKey(env, operation, dimension, value);
  let early: Promise<void> | undefined;
  let identified: { key: string; result: Promise<void> } | undefined;

  async function beforeRequest() {
    const ip = trustedIp === undefined ? undefined :
      { key: key("ip", normalizeTrustedIp(trustedIp)), max: policy.ip };
    return early ??= consume(db, policy.seconds, { key: key("global"), max: policy.global }, ip);
  }

  async function forIdentity(identity: Identity) {
    await beforeRequest();
    let rule: Counter;
    if ("account" in policy && "email" in identity) {
      const email = emailSchema.safeParse(identity.email);
      if (!email.success) throw handleValidationError(email.error);
      rule = { key: key("account", email.data), max: policy.account };
    } else if ("user" in policy && "access" in identity) {
      const access = identity.access;
      if (access.status === "UNAUTHENTICATED") {
        throw new AppError("Debe iniciar sesión.", ERROR_STATUS.UNAUTHORIZED, "UNAUTHORIZED");
      }
      if (access.status !== "AUTHENTICATED" && access.status !== "PASSWORD_CHANGE_REQUIRED") {
        throw new AppError("Acceso denegado.", ERROR_STATUS.FORBIDDEN, "FORBIDDEN");
      }
      const id = uuidSchema.safeParse(access.userId);
      if (!id.success || !uuidSchema.safeParse(access.sessionId).success) unavailable();
      rule = { key: key("user", id.data.toLowerCase()), max: policy.user };
    } else {
      throw new TypeError("Dimensión incompatible con la operación.");
    }
    if (identified && identified.key !== rule.key) throw new TypeError("La identidad de la solicitud cambió.");
    identified ??= { key: rule.key, result: consume(db, policy.seconds, rule) };
    return identified.result;
  }

  // Solo después del rechazo ordinario y de verificar la firma del token.
  async function forRevocation(token: string) {
    if (operation !== "sign-out") throw new TypeError("Operación incompatible.");
    const result = await beforeRequest().catch(error => error);
    if (!(result instanceof RateLimitError)) throw result ?? new TypeError("Cuota ordinaria disponible.");
    try {
      await consume(db, revocationLimits.seconds,
        { key: key("reserve"), max: revocationLimits.global },
        { key: key("session", token), max: revocationLimits.session });
    } catch (error) {
      if (error instanceof RateLimitError) throw new RateLimitError(Math.max(result.retryAfter, error.retryAfter));
      throw error;
    }
  }

  return { beforeRequest, forIdentity, forRevocation };
}

// Un lote por invocación. Continuar con el cursor devuelto hasta recibir null.
export async function cleanExpiredAuthLimits(db: SessionDb, cursor = "") {
  if (db instanceof NodePgTransaction) throw new TypeError("La limpieza requiere una conexión raíz.");
  try {
    return await db.transaction(async tx => {
      const rows = await tx.select().from(rateLimits)
        .where(sql`${rateLimits.key} like 'ggt:v1:%' and ${rateLimits.key} > ${cursor}`)
        .orderBy(rateLimits.key).limit(100).for("update", { skipLocked: true });
      const now = await databaseTime(tx);
      const expired = rows.filter(row => row.lastRequest <= now &&
        /^ggt:v1:(sign-in|change-password|session|sign-out):(global|ip|account|user|reserve|session):[0-9a-f]{64}$/.test(row.key));
      if (expired.length) {
        await tx.delete(rateLimits).where(inArray(rateLimits.id, expired.map(row => row.id)));
      }
      return { deleted: expired.length, cursor: rows.length === 100 ? rows[99].key : null };
    });
  } catch {
    unavailable();
  }
}
