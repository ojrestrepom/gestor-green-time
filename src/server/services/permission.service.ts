import { acquireAdministrationLock } from "../db/administration-lock";
import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { isPermissionCode, permissionCatalog, SYSTEM_ADMIN } from "../../constants/permissions";
import * as schema from "../db/schema";

const { permissions, roles, rolePermissions } = schema;

export class ReservedRoleConflict extends Error {
  constructor() {
    super("SYSTEM_ADMIN pertenece a un rol configurable. Sincronización cancelada.");
  }
}

export async function syncPermissions(db: NodePgDatabase<typeof schema>) {
  return db.transaction(async tx => {
    // Clave estable del catálogo, hasta el fin de la transacción exterior.
    await acquireAdministrationLock(tx);
    const stored = await tx.select().from(permissions).orderBy(permissions.code);
    const byCode = new Map(stored.map(p => [p.code, p]));
    const obsolete = stored.filter(p => !isPermissionCode(p.code)).map(p => p.code);
    const missing = permissionCatalog.filter(p => !byCode.has(p.code));
    if (missing.length) await tx.insert(permissions).values(missing);

    let updated = 0;
    for (const { code, name, description, module } of permissionCatalog) {
      const old = byCode.get(code);
      if (old && (old.name !== name || old.description !== description || old.module !== module)) {
        await tx.update(permissions).set({ name, description, module }).where(eq(permissions.code, code));
        updated++;
      }
    }

    const [existing] = await tx.select().from(roles)
      .where(eq(roles.code, SYSTEM_ADMIN.code)).for("update");
    if (existing && !existing.isSystem) throw new ReservedRoleConflict();
    let status: "created" | "updated" | "unchanged" = "unchanged";
    let id: string;
    if (!existing) {
      const [role] = await tx.insert(roles).values(SYSTEM_ADMIN).returning({ id: roles.id });
      id = role.id;
      status = "created";
    } else {
      id = existing.id;
      if (!existing.isActive || existing.name !== SYSTEM_ADMIN.name ||
          existing.description !== SYSTEM_ADMIN.description) {
        await tx.update(roles).set(SYSTEM_ADMIN).where(eq(roles.id, id));
        status = "updated";
      }
    }

    const assigned = await tx.select({ code: rolePermissions.permissionCode })
      .from(rolePermissions).where(eq(rolePermissions.roleId, id));
    const codes = new Set(assigned.map(p => p.code));
    const grants = permissionCatalog.filter(p => !codes.has(p.code))
      .map(p => ({ roleId: id, permissionCode: p.code }));
    if (grants.length) await tx.insert(rolePermissions).values(grants);

    return {
      inserted: missing.length, updated,
      unchanged: permissionCatalog.length - missing.length - updated, obsolete,
      role: { id, status },
      assignments: { added: grants.length, retained: assigned.length },
    };
  });
}
