import "server-only";

import { and, eq, inArray, or, sql } from "drizzle-orm";
import { NodePgTransaction } from "drizzle-orm/node-postgres";
import { AUDIT_ACTIONS as A, AUDIT_ENTITY_TYPES } from "@/constants/audit.constants";
import { PERMISSIONS as P, SYSTEM_ADMIN, isPermissionCode, permissionCatalog, type PermissionCode } from "@/constants/permissions";
import type { AuditInput } from "@/validators/audit.validation";
import { roleCommandSchema, type RoleCommand } from "@/validators/role.validation";
import { assertDelegablePermissions } from "../auth/authorization.service";
import { roleRequestLimit } from "../auth/rate-limit";
import { authorization } from "../auth/request-authorization";
import { isSessionCurrent, type SessionDb } from "../auth/session";
import { acquireAdministrationLock, type AdministrationTransaction } from "../db/administration-lock";
import { roles, rolePermissions, sessions, userRoles, users } from "../db/schema";
import { AppError } from "../errors/app-error";
import { recordAudit } from "./audit.service";
import { findAdministrator } from "./password.service";

const fields = {
  id: roles.id, code: roles.code, name: roles.name, description: roles.description,
  isActive: roles.isActive, isSystem: roles.isSystem,
};
const pageSize = 20;

async function grants(tx: AdministrationTransaction, ids: string[]) {
  const rows = await tx.select({ roleId: rolePermissions.roleId, code: rolePermissions.permissionCode })
    .from(rolePermissions).where(inArray(rolePermissions.roleId, ids));
  return (id: string) => rows.filter(row => row.roleId === id).map(row => row.code).filter(isPermissionCode);
}

async function listRoles(db: SessionDb, headers: Headers, filter: Extract<RoleCommand, { action: "list" }>) {
  return db.transaction(async tx => {
    const { permissions } = await authorization(tx, headers).requirePermission(P.ROLES_READ);
    const where = and(
      filter.search ? or(
        sql`strpos(lower(${roles.name}), lower(${filter.search})) > 0`,
        sql`strpos(lower(${roles.code}), lower(${filter.search})) > 0`,
      ) : undefined,
      filter.status === "all" ? undefined : eq(roles.isActive, filter.status === "active"),
    );
    const totalItems = await tx.$count(roles, where);
    const totalPages = Math.ceil(totalItems / pageSize);
    const page = Math.min(filter.page, totalPages || 1);
    const rows = await tx.select(fields).from(roles).where(where).orderBy(roles.name, roles.id)
      .limit(pageSize).offset((page - 1) * pageSize);
    const assigned = await grants(tx, rows.map(row => row.id));
    return {
      items: rows.map(row => ({ ...row, permissionCodes: assigned(row.id) })),
      pagination: { totalItems, totalPages, page, pageSize }, permissions,
      catalog: permissions.includes(P.PERMISSIONS_READ) ? permissionCatalog : null,
    };
  }, { isolationLevel: "repeatable read" });
}

export type RoleList = Awaited<ReturnType<typeof listRoles>>;

function conflict(message: string): never {
  throw new AppError(message, 409, "CONFLICT");
}

async function checkRecipients(tx: AdministrationTransaction, roleId: string, held: readonly PermissionCode[]) {
  const recipients = tx.select({ id: userRoles.userId }).from(userRoles).where(eq(userRoles.roleId, roleId));
  const current = await tx.selectDistinct({ code: rolePermissions.permissionCode }).from(userRoles)
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .where(and(inArray(userRoles.userId, recipients), eq(roles.isActive, true)));
  assertDelegablePermissions(held, current.map(row => row.code).filter(isPermissionCode));
}

const required = {
  create: P.ROLES_CREATE, update: P.ROLES_UPDATE, status: P.ROLES_CHANGE_STATUS,
  permissions: P.ROLES_ASSIGN_PERMISSIONS,
};

export async function manageRoles(db: SessionDb, headers: Headers, body: unknown) {
  if (db instanceof NodePgTransaction) throw new TypeError("Se requiere una conexión raíz.");
  const command = roleCommandSchema.parse(body);
  await roleRequestLimit(process.env, command.action).check(db);
  if (command.action === "list") return listRoles(db, headers, command);
  const needed = new Set<PermissionCode>([required[command.action]]);
  if (command.action === "permissions" || (command.action === "create" && command.permissionCodes.length)) {
    needed.add(P.ROLES_ASSIGN_PERMISSIONS);
    needed.add(P.PERMISSIONS_READ);
  }

  return db.transaction(async tx => {
    const auth = authorization(tx, headers);
    const authorize = () => auth.requireAllPermissions([...needed]);
    const { userId: actorId, sessionId } = await authorize();
    await acquireAdministrationLock(tx);
    await tx.select({ id: users.id }).from(users).where(eq(users.id, actorId)).for("update");
    const [session] = await tx.select({ created: sessions.createdAt, expires: sessions.expiresAt })
      .from(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.userId, actorId))).for("update");
    const actor = await authorize();
    if (!session || actor.userId !== actorId || actor.sessionId !== sessionId) {
      throw new AppError("La sesión ya no es válida.", 401, "UNAUTHORIZED");
    }
    const audit = async (entityId: string, action: AuditInput["action"],
      previousValues: AuditInput["previousValues"], newValues: AuditInput["newValues"]) => {
      const event = await recordAudit(tx, {
        actorId, entityId, entityType: AUDIT_ENTITY_TYPES.ROLE, action, previousValues, newValues,
      });
      if (!event.recorded) conflict("No hay cambios para guardar.");
      if (!event.id) throw new Error("Falta evidencia de auditoría.");
    };
    let roleId: string;
    let previous: PermissionCode[] = [];
    if (command.action === "create") {
      const { code, name, description } = command;
      if (code === SYSTEM_ADMIN.code) conflict("Código reservado.");
      const values = { code, name, description, isActive: true };
      const [created] = await tx.insert(roles).values({ ...values, isSystem: false, createdBy: actorId })
        .onConflictDoNothing().returning({ id: roles.id });
      if (!created) conflict("El código ya está en uso.");
      roleId = created.id;
      await audit(roleId, A.ROLES_CREATED, null, values);
    } else {
      roleId = command.roleId;
      const where = eq(roles.id, roleId);
      const [role] = await tx.select(fields).from(roles).where(where).for("update");
      if (!role) throw new AppError("Rol no disponible.", 404, "NOT_FOUND");
      if (role.isSystem || role.code === SYSTEM_ADMIN.code) conflict("El rol del sistema está protegido.");
      previous = (await grants(tx, [roleId]))(roleId);
      assertDelegablePermissions(actor.permissions, previous);
      const stamp = { updatedBy: actorId, updatedAt: new Date() };
      if (command.action === "update") {
        const { name, description } = command;
        await tx.update(roles).set({ name, description, ...stamp }).where(where);
        await audit(roleId, A.ROLES_UPDATED, { name: role.name, description: role.description }, { name, description });
      } else {
        await checkRecipients(tx, roleId, actor.permissions);
        if (command.action === "status") {
          const isActive = command.active;
          if (role.isActive === isActive) conflict("El estado ya cambió.");
          await tx.update(roles).set({ isActive, ...stamp }).where(where);
          await audit(roleId, isActive ? A.ROLES_ACTIVATED : A.ROLES_DEACTIVATED, { isActive: role.isActive }, { isActive });
        } else {
          await tx.update(roles).set(stamp).where(where);
        }
      }
    }

    if (command.action === "permissions" || (command.action === "create" && command.permissionCodes.length)) {
      const next = command.permissionCodes;
      assertDelegablePermissions(actor.permissions, next);
      const removed = previous.filter(code => !next.includes(code));
      const added = next.filter(code => !previous.includes(code));
      if (removed.length) await tx.delete(rolePermissions).where(and(
        eq(rolePermissions.roleId, roleId), inArray(rolePermissions.permissionCode, removed),
      ));
      if (added.length) await tx.insert(rolePermissions).values(
        added.map(permissionCode => ({ roleId, permissionCode, assignedBy: actorId })),
      );
      await audit(roleId, A.ROLES_PERMISSIONS_CHANGED, { permissionCodes: previous }, { permissionCodes: next });
    }
    // Evaluar la unión efectiva después del cambio, antes de confirmar también la auditoría.
    if ((command.action === "permissions" || command.action === "status") && !await findAdministrator(tx, actorId)) {
      conflict("Debe conservarse al menos un administrador disponible.");
    }
    if (!isSessionCurrent(session.created, session.expires)) {
      throw new AppError("La sesión venció.", 401, "UNAUTHORIZED");
    }
    return { roleId, created: command.action === "create" };
  }, { isolationLevel: "read committed" });
}
