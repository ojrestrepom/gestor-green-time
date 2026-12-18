import "server-only";

import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, eq, inArray } from "drizzle-orm";
import { NodePgTransaction } from "drizzle-orm/node-postgres";
import { ERROR_STATUS } from "../../constants/error.constants";
import { passwordSchema, uuidSchema } from "../../validators/common.validation";
import type { AdministrationTransaction } from "../db/administration-lock";
import { accounts, users } from "../db/schema";
import { AppError } from "../errors/app-error";
import { handleValidationError } from "../errors/validation-error";

type Tx = AdministrationTransaction;

function invalidCredential(): never {
  throw new Error("No se pudo comprobar la integridad de la credencial.");
}

function checkTransaction(tx: Tx) {
  if (!(tx instanceof NodePgTransaction)) throw new TypeError("Se requiere una transacción.");
}

function target(userId: string) {
  return and(eq(accounts.userId, userId), eq(accounts.providerId, "credential"));
}

type CredentialRow = { accountId: string; hash: string | null };

function consistent(userId: string, rows: CredentialRow[]) {
  return rows.length === 1 && rows[0].accountId === userId &&
    !!rows[0].hash && /^[0-9a-f]{32}:[0-9a-f]{128}$/.test(rows[0].hash);
}

// La selección preliminar no garantiza disponibilidad hasta repetirla bajo bloqueo.
export async function consistentCredentialIds(tx: Tx, ids: string[], lock: boolean) {
  checkTransaction(tx);
  const query = tx.select({
    userId: accounts.userId, accountId: accounts.accountId, hash: accounts.password,
  }).from(accounts).where(and(inArray(accounts.userId, ids), eq(accounts.providerId, "credential")))
    .orderBy(accounts.id);
  const rows = lock ? await query.for("update") : await query;
  const grouped = new Map<string, CredentialRow[]>();
  for (const row of rows) {
    const list = grouped.get(row.userId) ?? [];
    list.push(row);
    grouped.set(row.userId, list);
  }
  return new Set(ids.filter(id => consistent(id, grouped.get(id) ?? [])));
}

// El llamador ya bloqueó al usuario. El formato corresponde al proveedor oficial 1.7.30.
async function readLocked(tx: Tx, userId: string) {
  const rows = await tx.select({
    id: accounts.id, accountId: accounts.accountId, hash: accounts.password,
  }).from(accounts).where(target(userId)).orderBy(accounts.id).limit(2).for("update");
  const row = rows[0];
  if (!consistent(userId, rows) || !row.hash) invalidCredential();
  return { id: row.id, hash: row.hash };
}

async function lockCredential(tx: Tx, userId: string) {
  checkTransaction(tx);
  if (!uuidSchema.safeParse(userId).success) invalidCredential();
  const [user] = await tx.select({ id: users.id }).from(users)
    .where(eq(users.id, userId)).for("update");
  if (!user) invalidCredential();
  return readLocked(tx, user.id);
}

export async function lockUserCredential(tx: Tx, userId: string): Promise<void> {
  await lockCredential(tx, userId);
}

export async function lockLoginIdentity(tx: Tx, email: string) {
  checkTransaction(tx);
  const [user] = await tx.select({ id: users.id }).from(users)
    .where(eq(users.email, email.toLowerCase())).for("update");
  // Si no existe, conservar el trabajo criptográfico de Better Auth para correos desconocidos.
  if (!user) return null;
  await readLocked(tx, user.id);
  return user.id;
}

async function matches(hash: string, password: string) {
  // Límite defensivo de inicio de sesión en unidades UTF-16, sin mínimo de establecimiento.
  if (typeof password !== "string" || password.length > 256) return false;
  return verifyPassword({ hash, password });
}

export async function matchesCredential(tx: Tx, userId: string, candidate: string) {
  const { hash } = await lockCredential(tx, userId);
  return matches(hash, candidate);
}

async function replace(tx: Tx, userId: string, next: string, proof: { current: string } | null) {
  checkTransaction(tx);
  const parsed = passwordSchema.safeParse(next);
  if (!parsed.success) throw handleValidationError(parsed.error);
  const { id, hash } = await lockCredential(tx, userId);
  if (proof && !await matches(hash, proof.current)) {
    throw new AppError("Contraseña actual incorrecta.", ERROR_STATUS.VALIDATION_ERROR, "VALIDATION_ERROR");
  }
  if (await matches(hash, parsed.data)) {
    throw new AppError("La contraseña debe ser diferente de la actual.", ERROR_STATUS.VALIDATION_ERROR, "VALIDATION_ERROR");
  }
  const password = await hashPassword(parsed.data);
  // Los errores de Drizzle pueden incluir el hash como parámetro de la consulta.
  try {
    const rows = await tx.update(accounts).set({ password })
      .where(and(target(userId), eq(accounts.id, id), eq(accounts.accountId, userId.toLowerCase())))
      .returning({ id: accounts.id });
    if (rows.length !== 1 || rows[0].id !== id) invalidCredential();
  } catch {
    throw new Error("No se pudo sustituir la credencial.");
  }
}

export function changeCredential(tx: Tx, userId: string, current: string, next: string) {
  return replace(tx, userId, next, { current });
}

export function replaceCredential(tx: Tx, userId: string, next: string) {
  return replace(tx, userId, next, null);
}
