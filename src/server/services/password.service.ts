import "server-only";

import { and, countDistinct, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { NodePgTransaction } from "drizzle-orm/node-postgres";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "../../constants/audit.constants";
import { ERROR_STATUS } from "../../constants/error.constants";
import { ESSENTIAL_ADMIN_PERMISSIONS, PERMISSIONS } from "../../constants/permissions";
import {
  changePasswordSchema, resetPasswordSchema, type ChangePasswordInput, type ResetPasswordInput,
} from "../../validators/password.validation";
import { createAuthInstances } from "../auth/auth.config";
import {
  assertDelegablePermissions, createAuthorization, getEffectivePermissions, hasEssentialAdminPermissions,
} from "../auth/authorization.service";
import { changeCredential, consistentCredentialIds, lockUserCredential, replaceCredential } from "../auth/credentials";
import {
  credentialFields, credentialStatus, getSessionAccess, isSessionCurrent, type SessionDb,
} from "../auth/session";
import { revokeUserSessions } from "../auth/session.service";
import { generateTemporaryPassword, temporaryPasswordLifetimeMs } from "../auth/temporary-password";
import { acquireAdministrationLock, type AdministrationTransaction } from "../db/administration-lock";
import { rolePermissions, roles, sessions, userRoles, users } from "../db/schema";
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
  expected?: { userId: string; sessionId: string },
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
    if (expected && (expected.userId !== userId || expected.sessionId !== sessionId)) unauthorized();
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

export type ResetPasswordResult = {
  userId: string;
  temporaryPassword: string;
  temporaryPasswordExpiresAt: string;
};

function unavailable(): never {
  throw new AppError("No se puede garantizar la disponibilidad administrativa.", ERROR_STATUS.CONFLICT, "CONFLICT");
}

export async function findAdministrator(tx: AdministrationTransaction, actorId: string, targetId?: string) {
  const candidates = await tx.select({ id: users.id }).from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id))
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .where(and(targetId ? ne(users.id, targetId) : undefined, eq(users.isActive, true), eq(users.mustChangePassword, false),
      isNull(users.temporaryPasswordExpiresAt), eq(roles.isActive, true),
      inArray(rolePermissions.permissionCode, ESSENTIAL_ADMIN_PERMISSIONS)))
    .groupBy(users.id)
    .having(eq(countDistinct(rolePermissions.permissionCode), ESSENTIAL_ADMIN_PERMISSIONS.length))
    .orderBy(users.id);
  const ids = candidates.map(row => row.id);
  const valid = await consistentCredentialIds(tx, ids, false);
  return valid.has(actorId) ? actorId : ids.find(id => valid.has(id));
}

export async function resetPasswordWithDatabase(
  db: SessionDb, env: NodeJS.Dict<string>, requestHeaders: Headers, input: ResetPasswordInput,
): Promise<ResetPasswordResult> {
  if (db instanceof NodePgTransaction) throw new TypeError("El restablecimiento requiere una conexión raíz.");
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) throw handleValidationError(parsed.error);
  const { userId } = parsed.data;
  const headers = new Headers(requestHeaders);

  const result = await db.transaction(async tx => {
    const { auth } = createAuthInstances(tx, env);
    const authorization = createAuthorization(
      () => getSessionAccess(tx, auth, new Headers(headers)),
      id => getEffectivePermissions(tx, id),
    );
    const authorize = () => authorization.requirePermission(PERMISSIONS.USERS_RESET_PASSWORD);
    const { userId: actorId, sessionId } = await authorize();
    if (actorId === userId) forbidden();
    await acquireAdministrationLock(tx);

    // Solo bloquear al actor, al destinatario y, si hace falta, a un administrador adicional.
    const adminId = await findAdministrator(tx, actorId, userId);
    const ids = adminId ? [actorId, userId, adminId] : [actorId, userId];
    const locked = await tx.select({ id: users.id, ...credentialFields }).from(users)
      .where(inArray(users.id, ids)).orderBy(users.id).for("update");
    const valid = await consistentCredentialIds(tx, adminId ? [userId, adminId] : [userId], true);
    const sessionRows = await tx.select({
      id: sessions.id, userId: sessions.userId, created: sessions.createdAt, expires: sessions.expiresAt,
    }).from(sessions).where(or(eq(sessions.userId, userId),
      and(eq(sessions.userId, actorId), eq(sessions.id, sessionId))))
      .orderBy(sessions.id).for("update");
    const session = sessionRows.find(row => row.id === sessionId && row.userId === actorId);
    if (!session) unauthorized();
    const actor = await authorize();
    if (actor.userId !== actorId || actor.sessionId !== sessionId) unauthorized();

    const before = locked.find(row => row.id === userId);
    if (!before?.isActive) {
      throw new AppError("Destinatario no disponible.", ERROR_STATUS.VALIDATION_ERROR, "VALIDATION_ERROR");
    }
    assertDelegablePermissions(actor.permissions, await getEffectivePermissions(tx, userId));
    if (!valid.has(userId)) {
      throw new AppError("Credencial no disponible.", ERROR_STATUS.CONFLICT, "CONFLICT");
    }
    const admin = locked.find(row => row.id === adminId);
    if (!admin?.isActive || admin.mustChangePassword || admin.temporaryPasswordExpiresAt !== null ||
        !valid.has(admin.id) || !hasEssentialAdminPermissions(
          admin.id === actorId ? actor.permissions : await getEffectivePermissions(tx, admin.id),
        )) unavailable();

    const temporaryPassword = generateTemporaryPassword();
    await replaceCredential(tx, userId, temporaryPassword);
    const issuedAt = new Date();
    const expiry = new Date(issuedAt.getTime() + temporaryPasswordLifetimeMs);
    const rows = await tx.update(users).set({
      mustChangePassword: true, temporaryPasswordExpiresAt: expiry, updatedBy: actorId, updatedAt: issuedAt,
    }).where(and(eq(users.id, userId), eq(users.isActive, true)))
      .returning({ id: users.id, ...credentialFields });
    const after = rows[0];
    if (rows.length !== 1 || after.id !== userId || !after.mustChangePassword ||
        after.temporaryPasswordExpiresAt?.getTime() !== expiry.getTime()) {
      throw new Error("No se confirmó el restablecimiento.");
    }
    await revokeUserSessions(tx, userId);
    const evidence = await recordAudit(tx, {
      actorId, entityId: userId, entityType: AUDIT_ENTITY_TYPES.USER, action: AUDIT_ACTIONS.USERS_PASSWORD_RESET,
      previousValues: {
        mustChangePassword: before.mustChangePassword,
        temporaryPasswordExpiresAt: before.temporaryPasswordExpiresAt,
      },
      newValues: {
        mustChangePassword: after.mustChangePassword,
        temporaryPasswordExpiresAt: after.temporaryPasswordExpiresAt,
      },
    });
    if (!evidence.recorded || !evidence.id) throw new Error("Falta evidencia del restablecimiento.");
    if (!isSessionCurrent(session.created, session.expires)) unauthorized();
    if (credentialStatus(after) !== "PASSWORD_CHANGE_REQUIRED") unavailable();
    return { userId, temporaryPassword, temporaryPasswordExpiresAt: expiry.toISOString() };
  }, { isolationLevel: "read committed" });
  return result;
}

export async function resetPassword(input: ResetPasswordInput): Promise<ResetPasswordResult> {
  const { db } = await import("../db");
  const { headers } = await import("next/headers");
  return resetPasswordWithDatabase(db, process.env, await headers(), input);
}
