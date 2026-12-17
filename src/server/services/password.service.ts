import "server-only";

import { eq } from "drizzle-orm";
import { NodePgTransaction } from "drizzle-orm/node-postgres";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "../../constants/audit.constants";
import { ERROR_STATUS } from "../../constants/error.constants";
import { changePasswordSchema, type ChangePasswordInput } from "../../validators/password.validation";
import { createAuthInstances } from "../auth/auth.config";
import { changeCredential, lockUserCredential } from "../auth/credentials";
import {
  credentialFields, credentialStatus, getSessionAccess, isSessionCurrent, type SessionDb,
} from "../auth/session";
import { revokeUserSessions } from "../auth/session.service";
import { sessions, users } from "../db/schema";
import { AppError } from "../errors/app-error";
import { handleValidationError } from "../errors/validation-error";
import { recordAudit } from "./audit.service";

export type ChangePasswordResult = { reauthenticationRequired: true };

function unauthorized(): never {
  throw new AppError("Debe iniciar sesión.", ERROR_STATUS.UNAUTHORIZED, "UNAUTHORIZED");
}

function forbidden(): never {
  throw new AppError("Acceso denegado.", ERROR_STATUS.FORBIDDEN, "FORBIDDEN");
}

export async function changePasswordWithDatabase(
  db: SessionDb, env: NodeJS.Dict<string>, requestHeaders: Headers, input: ChangePasswordInput,
): Promise<ChangePasswordResult> {
  if (db instanceof NodePgTransaction) throw new TypeError("El cambio requiere una conexión raíz.");
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) throw handleValidationError(parsed.error);
  const { currentPassword, newPassword } = parsed.data;
  const headers = new Headers(requestHeaders);

  await db.transaction(async tx => {
    const { auth } = createAuthInstances(tx, env);
    async function authorize() {
      const access = await getSessionAccess(tx, auth, new Headers(headers));
      if (access.status === "UNAUTHENTICATED") unauthorized();
      if (access.status === "DENIED") forbidden();
      return access;
    }

    // Better Auth puede eliminar una sesión vencida al leerla. Un rechazo también revierte esa escritura.
    const { userId, sessionId } = await authorize();
    await lockUserCredential(tx, userId);
    const locked = await tx.select({
      id: sessions.id, created: sessions.createdAt, expires: sessions.expiresAt,
    }).from(sessions).where(eq(sessions.userId, userId)).orderBy(sessions.id).for("update");
    const session = locked.find(row => row.id === sessionId);
    if (!session) unauthorized();
    const current = await authorize();
    if (current.userId !== userId || current.sessionId !== sessionId) unauthorized();

    const subject = eq(users.id, userId);
    const [before] = await tx.select(credentialFields).from(users).where(subject);
    if (!before) unauthorized();
    await changeCredential(tx, userId, currentPassword, newPassword);
    const rows = await tx.update(users).set({
      mustChangePassword: false, temporaryPasswordExpiresAt: null, updatedBy: userId, updatedAt: new Date(),
    }).where(subject).returning({
      id: users.id, mustChangePassword: users.mustChangePassword, expires: users.temporaryPasswordExpiresAt,
    });
    const after = rows[0];
    if (rows.length !== 1 || after.id !== userId || after.mustChangePassword || after.expires !== null) {
      throw new Error("No se confirmó el cambio de estado.");
    }
    await revokeUserSessions(tx, userId);
    const evidence = await recordAudit(tx, {
      actorId: userId, entityId: userId, entityType: AUDIT_ENTITY_TYPES.USER,
      action: AUDIT_ACTIONS.USERS_PASSWORD_CHANGED,
      previousValues: {
        mustChangePassword: before.mustChangePassword,
        temporaryPasswordExpiresAt: before.temporaryPasswordExpiresAt,
      },
      newValues: { mustChangePassword: after.mustChangePassword, temporaryPasswordExpiresAt: after.expires },
    });
    if (!evidence.recorded || !evidence.id) throw new Error("Falta evidencia del cambio de contraseña.");

    // Usar los límites originales incluso si la espera ocurrió al escribir la auditoría.
    if (!isSessionCurrent(session.created, session.expires)) unauthorized();
    if (credentialStatus(before) === "DENIED") forbidden();
  }, { isolationLevel: "read committed" });

  return { reauthenticationRequired: true };
}

export async function changePassword(input: ChangePasswordInput): Promise<ChangePasswordResult> {
  const { db } = await import("../db");
  const { headers } = await import("next/headers");
  return changePasswordWithDatabase(db, process.env, await headers(), input);
}
