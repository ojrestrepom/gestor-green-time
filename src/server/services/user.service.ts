import "server-only";

import { and, eq, inArray } from "drizzle-orm";
import { NodePgTransaction } from "drizzle-orm/node-postgres";
import { AUDIT_ACTIONS as A, AUDIT_ENTITY_TYPES } from "../../constants/audit.constants";
import { ERROR_STATUS } from "../../constants/error.constants";
import { isPermissionCode, permissionCatalog, PERMISSIONS, SYSTEM_ADMIN } from "../../constants/permissions";
import { createUserSchema, type CreateUserInput } from "../../validators/user.validation";
import { createAuthInstances, provisionUser } from "../auth/auth.config";
import {
  assertDelegablePermissions, createAuthorization, getEffectivePermissions, type AuthorizedActor,
} from "../auth/authorization.service";
import { getSessionAccess, type SessionDb } from "../auth/session";
import { generateTemporaryPassword, temporaryPasswordLifetimeMs } from "../auth/temporary-password";
import { acquireAdministrationLock, type AdministrationTransaction } from "../db/administration-lock";
import { rolePermissions, roles, sessions, userRoles, users } from "../db/schema";
import { AppError } from "../errors/app-error";
import { handleValidationError } from "../errors/validation-error";
import { recordAudit } from "./audit.service";

export type CreateUserResult = {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  roleIds: string[];
  temporaryPassword: string;
  temporaryPasswordExpiresAt: string;
};

function authorize(db: SessionDb, env: NodeJS.Dict<string>, headers: Headers) {
  const { auth } = createAuthInstances(db, env);
  return createAuthorization(
    () => getSessionAccess(db, auth, headers),
    id => getEffectivePermissions(db, id),
  ).requireAllPermissions([PERMISSIONS.USERS_CREATE, PERMISSIONS.USERS_ASSIGN_ROLES]);
}

function unauthorized(): never {
  throw new AppError("Debe iniciar sesión.", ERROR_STATUS.UNAUTHORIZED, "UNAUTHORIZED");
}

async function lockActor(tx: AdministrationTransaction, actor: AuthorizedActor) {
  const [user] = await tx.select({ id: users.id }).from(users)
    .where(eq(users.id, actor.userId)).for("update");
  if (!user) unauthorized();
  const [session] = await tx.select({ id: sessions.id }).from(sessions)
    .where(and(eq(sessions.id, actor.sessionId), eq(sessions.userId, actor.userId))).for("update");
  if (!session) unauthorized();
}

function sameRoles(ids: string[], expected: string[]) {
  const found = new Set(ids);
  return found.size === expected.length && expected.every(id => found.has(id));
}

export async function validateRoles(tx: AdministrationTransaction, actor: AuthorizedActor, ids: string[]) {
  const rows = await tx.select({
    id: roles.id, reservedCode: roles.code, protectedRole: roles.isSystem, code: rolePermissions.permissionCode,
  })
    .from(roles).leftJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .where(and(inArray(roles.id, ids), eq(roles.isActive, true)));
  if (!sameRoles(rows.map(row => row.id), ids)) {
    throw new AppError("Selección de roles inválida.", ERROR_STATUS.VALIDATION_ERROR, "VALIDATION_ERROR");
  }
  const codes = new Set(rows.flatMap(({ code }) => code && isPermissionCode(code) ? [code] : []));
  assertDelegablePermissions(actor.permissions, [...codes]);
  const admin = rows.find(row => row.reservedCode === SYSTEM_ADMIN.code);
  if (admin) {
    if (!admin.protectedRole) {
      throw new AppError("Rol reservado sin protección.", ERROR_STATUS.CONFLICT, "CONFLICT");
    }
    assertDelegablePermissions(actor.permissions, permissionCatalog.map(p => p.code));
  }
}

async function auditCreation(
  tx: AdministrationTransaction, actorId: string,
  identity: Awaited<ReturnType<typeof provisionUser>>, roleIds: string[],
) {
  const { id, firstName, lastName, email, phone, jobTitle, isActive } = identity;
  const target = { actorId, entityType: AUDIT_ENTITY_TYPES.USER, entityId: id };
  const events = [
    { action: A.USERS_CREATED, previousValues: null,
      newValues: { firstName, lastName, email, phone, jobTitle, isActive } },
    { action: A.USERS_ROLES_CHANGED, previousValues: { roleIds: [] }, newValues: { roleIds } },
    { action: A.USERS_ACTIVATED, previousValues: { isActive }, newValues: { isActive: true } },
  ] as const;
  for (const event of events) {
    const result = await recordAudit(tx, { ...target, ...event });
    if (!result.recorded || !result.id) throw new Error("Falta evidencia del alta.");
  }
}

export async function createUserWithDatabase(
  db: SessionDb, env: NodeJS.Dict<string>, requestHeaders: Headers, input: CreateUserInput,
): Promise<CreateUserResult> {
  if (db instanceof NodePgTransaction) throw new TypeError("El alta requiere una conexión raíz.");
  const parsed = createUserSchema.safeParse(input);
  if (!parsed.success) throw handleValidationError(parsed.error);
  const { roleIds, ...profile } = parsed.data;
  const headers = new Headers(requestHeaders);
  const result = await db.transaction(async tx => {
    const initial = await authorize(tx, env, headers);
    await acquireAdministrationLock(tx);
    await lockActor(tx, initial);
    const actor = await authorize(tx, env, headers);
    if (actor.sessionId !== initial.sessionId || actor.userId !== initial.userId) unauthorized();
    await validateRoles(tx, actor, roleIds);

    const temporaryPassword = generateTemporaryPassword();
    const identity = await provisionUser(tx, profile, temporaryPassword, env);
    const assignments = await tx.insert(userRoles).values(roleIds.map(roleId => ({
      userId: identity.id, roleId, assignedBy: actor.userId,
    }))).returning({ roleId: userRoles.roleId, userId: userRoles.userId, by: userRoles.assignedBy });
    const assigned = assignments.map(row => row.roleId).sort();
    if (assigned.length !== roleIds.length || !sameRoles(assigned, roleIds) ||
        assignments.some(row => row.userId !== identity.id || row.by !== actor.userId)) {
      throw new Error("No se confirmaron las asignaciones.");
    }

    const issuedAt = new Date();
    const expires = new Date(issuedAt.getTime() + temporaryPasswordLifetimeMs);
    const rows = await tx.update(users).set({
      isActive: true, mustChangePassword: true, emailVerified: false, lastLoginAt: null,
      temporaryPasswordExpiresAt: expires, createdBy: actor.userId, updatedBy: actor.userId,
      updatedAt: issuedAt,
    }).where(and(eq(users.id, identity.id), eq(users.isActive, false))).returning({
      userId: users.id, firstName: users.firstName, lastName: users.lastName, email: users.email,
      active: users.isActive, expires: users.temporaryPasswordExpiresAt,
    });
    const row = rows[0];
    if (rows.length !== 1 || row.userId !== identity.id || !row.active ||
        row.expires?.getTime() !== expires.getTime()) throw new Error("No se confirmó la activación.");

    await auditCreation(tx, actor.userId, identity, assigned);
    const finalActor = await authorize(tx, env, headers);
    if (finalActor.sessionId !== actor.sessionId || finalActor.userId !== actor.userId) unauthorized();
    await validateRoles(tx, finalActor, roleIds);
    return {
      userId: row.userId, firstName: row.firstName, lastName: row.lastName, email: row.email,
      roleIds: assigned, temporaryPassword, temporaryPasswordExpiresAt: row.expires.toISOString(),
    };
  }, { isolationLevel: "read committed" });
  return result;
}

export async function createUser(input: CreateUserInput): Promise<CreateUserResult> {
  const { db } = await import("../db");
  const { headers } = await import("next/headers");
  return createUserWithDatabase(db, process.env, await headers(), input);
}
