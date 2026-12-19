import "server-only";

import { and, asc, eq, inArray, or, sql } from "drizzle-orm";
import { NodePgTransaction } from "drizzle-orm/node-postgres";
import { AUDIT_ACTIONS as A, AUDIT_ENTITY_TYPES } from "@/constants/audit.constants";
import { PERMISSIONS as P } from "@/constants/permissions";
import type { AuditInput } from "@/validators/audit.validation";
import { userCommandSchema, type UserCommand } from "@/validators/user.validation";
import { createAuthInstances } from "../auth/auth.config";
import { assertDelegablePermissions, createAuthorization, getEffectivePermissions, hasEssentialAdminPermissions } from "../auth/authorization.service";
import { consistentCredentialIds } from "../auth/credentials";
import { userRequestLimit } from "../auth/rate-limit";
import { getSessionAccess, isSessionCurrent, type SessionDb } from "../auth/session";
import { revokeUserSessions } from "../auth/session.service";
import { acquireAdministrationLock } from "../db/administration-lock";
import { roles, sessions, userRoles, users } from "../db/schema";
import { AppError } from "../errors/app-error";
import { recordAudit } from "./audit.service";
import { findAdministrator, resetPasswordWithDatabase } from "./password.service";
import { createUserWithDatabase, validateRoles } from "./user.service";

const profile = {
  firstName: users.firstName, lastName: users.lastName, email: users.email,
  phone: users.phone, jobTitle: users.jobTitle,
};
const pageSize = 20;

function authorization(db: SessionDb, headers: Headers) {
  const { auth } = createAuthInstances(db, process.env);
  return createAuthorization(
    () => getSessionAccess(db, auth, new Headers(headers)),
    id => getEffectivePermissions(db, id),
  );
}

async function listUsers(db: SessionDb, headers: Headers, filter: Extract<UserCommand, { action: "list" }>) {
  return db.transaction(async tx => {
    const actor = await authorization(tx, headers).requirePermission(P.USERS_READ);
    const where = and(
      filter.search ? or(
        sql`strpos(lower(${users.name}), lower(${filter.search})) > 0`,
        sql`strpos(lower(${users.email}), lower(${filter.search})) > 0`,
      ) : undefined,
      filter.status === "all" ? undefined : eq(users.isActive, filter.status === "active"),
      filter.roleId ? inArray(users.id, tx.select({ id: userRoles.userId }).from(userRoles)
        .where(eq(userRoles.roleId, filter.roleId))) : undefined,
    );
    const totalItems = await tx.$count(users, where);
    const totalPages = Math.ceil(totalItems / pageSize);
    const page = Math.min(filter.page, totalPages || 1);
    const rows = await tx.select({ id: users.id, ...profile, isActive: users.isActive })
      .from(users).where(where).orderBy(asc(users.name), asc(users.id))
      .limit(pageSize).offset((page - 1) * pageSize);
    const assignments = await tx.select({ userId: userRoles.userId, roleId: userRoles.roleId })
      .from(userRoles).where(inArray(userRoles.userId, rows.map(u => u.id)));
    const options = await tx.select({ id: roles.id, name: roles.name, active: roles.isActive })
      .from(roles).orderBy(roles.name, roles.id);
    return {
      items: rows.map(row => ({
        ...row, roleIds: assignments.filter(a => a.userId === row.id).map(a => a.roleId),
      })),
      pagination: { page, pageSize, totalItems, totalPages },
      roles: options, actorId: actor.userId, permissions: actor.permissions,
    };
  }, { isolationLevel: "repeatable read" });
}

export type UserList = Awaited<ReturnType<typeof listUsers>>;

const required = {
  update: P.USERS_UPDATE, status: P.USERS_CHANGE_STATUS,
  revoke: P.USERS_REVOKE_SESSIONS, roles: P.USERS_ASSIGN_ROLES,
};

function conflict(message: string): never {
  throw new AppError(message, 409, "CONFLICT");
}

export async function manageUsers(db: SessionDb, headers: Headers, body: unknown) {
  if (db instanceof NodePgTransaction) throw new TypeError("Se requiere una conexión raíz.");
  const command = userCommandSchema.parse(body);
  await userRequestLimit(process.env, command.action).check(db);
  if (command.action === "list") return listUsers(db, headers, command);
  if (command.action === "create") return createUserWithDatabase(db, process.env, headers, command.input);
  const { userId } = command;
  if (command.action === "reset") return resetPasswordWithDatabase(db, process.env, headers, { userId });

  return db.transaction(async tx => {
    const auth = authorization(tx, headers);
    const authorize = () => auth.requirePermission(required[command.action]);
    const { userId: actorId, sessionId } = await authorize();
    await acquireAdministrationLock(tx);
    const protect = command.action === "roles" || command.action === "status";
    const backup = protect ? await findAdministrator(tx, actorId, userId) : undefined;
    const ids = backup ? [actorId, userId, backup] : [actorId, userId];
    const locked = await tx.select({
      id: users.id, ...profile, isActive: users.isActive,
      mustChangePassword: users.mustChangePassword, expires: users.temporaryPasswordExpiresAt,
    }).from(users).where(inArray(users.id, ids)).orderBy(users.id).for("update");
    const valid = protect ? await consistentCredentialIds(tx, ids, true) : new Set<string>();
    const revoke = command.action === "revoke" || (command.action === "status" && !command.active);
    const sessionRows = await tx.select({
      id: sessions.id, userId: sessions.userId, created: sessions.createdAt, expires: sessions.expiresAt,
    }).from(sessions).where(or(eq(sessions.id, sessionId), revoke ? eq(sessions.userId, userId) : undefined))
      .orderBy(sessions.id).for("update");
    const session = sessionRows.find(s => s.id === sessionId && s.userId === actorId);
    const actor = await authorize();
    if (!session || actor.userId !== actorId || actor.sessionId !== sessionId) {
      throw new AppError("La sesión ya no es válida.", 401, "UNAUTHORIZED");
    }
    const target = locked.find(row => row.id === userId);
    if (!target) throw new AppError("Usuario no disponible.", 404, "NOT_FOUND");
    assertDelegablePermissions(actor.permissions, await getEffectivePermissions(tx, userId));
    const subject = eq(users.id, userId);
    const stamp = { updatedBy: actorId, updatedAt: new Date() };
    const audit = async (action: AuditInput["action"], previousValues: AuditInput["previousValues"],
      newValues: AuditInput["newValues"]) => {
      const event = await recordAudit(tx, {
        actorId, entityId: userId, entityType: AUDIT_ENTITY_TYPES.USER, action, previousValues, newValues,
      });
      if (!event.recorded) conflict("No hay cambios para guardar.");
      if (!event.id) throw new Error("Falta evidencia de auditoría.");
    };

    if (command.action === "update") {
      const { firstName, lastName, email, phone, jobTitle } = target;
      const input = command.input;
      const [after] = await tx.update(users).set({
        ...input, ...stamp, name: input.firstName + " " + input.lastName,
        phone: input.phone || null, jobTitle: input.jobTitle || null,
        ...(input.email !== email && { emailVerified: false }),
      }).where(subject).returning(profile);
      await audit(A.USERS_UPDATED, { firstName, lastName, email, phone, jobTitle }, after);
    }

    if (command.action === "roles") {
      const assigned = async () => (await tx.select({ id: userRoles.roleId }).from(userRoles)
        .where(eq(userRoles.userId, userId))).map(row => row.id);
      const before = await assigned();
      const added = command.roleIds.filter(id => !before.includes(id));
      const removed = before.filter(id => !command.roleIds.includes(id));
      if (added.length) {
        await validateRoles(tx, actor, added);
        await tx.insert(userRoles).values(added.map(roleId => ({ userId, roleId, assignedBy: actorId })));
      }
      if (removed.length) await tx.delete(userRoles).where(and(
        eq(userRoles.userId, userId), inArray(userRoles.roleId, removed),
      ));
      await tx.update(users).set(stamp).where(subject);
      const after = await assigned();
      if (after.length !== command.roleIds.length || after.some(id => !command.roleIds.includes(id))) {
        throw new Error("No se confirmaron las asignaciones.");
      }
      await audit(A.USERS_ROLES_CHANGED, { roleIds: before }, { roleIds: after });
    }

    if (command.action === "status") {
      if (target.isActive === command.active) conflict("El estado ya cambió. Actualiza el listado.");
      if (command.active) {
        const [assignment] = await tx.select({ id: roles.id }).from(userRoles)
          .innerJoin(roles, eq(roles.id, userRoles.roleId))
          .where(and(eq(userRoles.userId, userId), eq(roles.isActive, true))).limit(1);
        if (!assignment || !valid.has(userId)) conflict("Se necesita una credencial válida y un rol activo.");
      }
      const [after] = await tx.update(users).set({ ...stamp, isActive: command.active }).where(subject)
        .returning({ isActive: users.isActive });
      if (after?.isActive !== command.active) throw new Error("No se confirmó el estado.");
      await audit(command.active ? A.USERS_ACTIVATED : A.USERS_DEACTIVATED,
        { isActive: target.isActive }, after);
    }

    if (protect) {
      const active = command.action === "status" ? command.active : target.isActive;
      const effective = await getEffectivePermissions(tx, userId);
      assertDelegablePermissions(actor.permissions, effective);
      const admin = locked.find(row => row.id === backup);
      const available = admin?.isActive && !admin.mustChangePassword && !admin.expires &&
        valid.has(admin.id) && hasEssentialAdminPermissions(await getEffectivePermissions(tx, admin.id));
      const retained = active && !target.mustChangePassword && !target.expires &&
        valid.has(userId) && hasEssentialAdminPermissions(effective);
      if (!available && !retained) conflict("Debe quedar al menos un administrador con acceso efectivo.");
    }

    if (revoke) {
      const revokedCount = sessionRows.filter(row => row.userId === userId).length;
      await revokeUserSessions(tx, userId);
      if (await tx.$count(sessions, eq(sessions.userId, userId))) throw new Error("Revocación incompleta.");
      await audit(A.USERS_SESSIONS_REVOKED, null, { revokedCount });
    }
    if (!isSessionCurrent(session.created, session.expires)) {
      throw new AppError("La sesión venció.", 401, "UNAUTHORIZED");
    }
    return { userId };
  }, { isolationLevel: "read committed" });
}
