import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { and, eq } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { withTestDatabase } from "../../scripts/lib/test-db";
import { isPermissionCode, permissionCatalog, PERMISSIONS, SYSTEM_ADMIN } from "../../src/constants/permissions";
import * as schema from "../../src/server/db/schema";
import { ReservedRoleConflict, syncPermissions } from "../../src/server/services/permission.service";

const { permissions, roles, rolePermissions } = schema;
type Db = NodePgDatabase<typeof schema>;

async function fixture(db: Db, run: (tx: Db) => Promise<void>) {
  const rollback = new Error("Fin de prueba");
  try {
    await db.transaction(async tx => {
      await run(tx);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
}

async function snapshot(db: Db) {
  return {
    catalog: await db.select().from(permissions).orderBy(permissions.code),
    roles: await db.select().from(roles).orderBy(roles.id),
    grants: await db.select().from(rolePermissions)
      .orderBy(rolePermissions.roleId, rolePermissions.permissionCode),
  };
}

test("catálogo inicial, UUID estable y segunda ejecución sin escrituras", () =>
  withTestDatabase(async client => {
    const db = drizzle(client, { schema });
    await fixture(db, async tx => {
      const result = await syncPermissions(tx);
      const first = await snapshot(tx);
      const id = result.role.id;
      assert.deepEqual(result, {
        inserted: 13, updated: 0, unchanged: 0, obsolete: [],
        role: { id, status: "created" }, assignments: { added: 13, retained: 0 },
      });
      assert.match(id, /^[a-f0-9-]{36}$/);
      assert.equal(first.roles.length, 1);
      assert.deepEqual(first.roles[0], { ...first.roles[0], ...SYSTEM_ADMIN, id });
      assert.deepEqual(new Set(first.catalog), new Set(permissionCatalog));
      assert.equal(first.grants.length, 13);
      assert.ok(first.grants.every(g => g.roleId === id && isPermissionCode(g.permissionCode)));
      for (const table of [schema.userRoles, schema.users, schema.accounts, schema.sessions,
        schema.verifications, schema.rateLimits, schema.auditLogs]) {
        assert.equal(await tx.$count(table), 0);
      }
      // Una actualización redundante cambia ctid incluso con valores y fechas idénticos.
      const versions = async () => (await client.query(`
        SELECT tableoid, ctid FROM permissions UNION ALL
        SELECT tableoid, ctid FROM roles UNION ALL
        SELECT tableoid, ctid FROM role_permissions ORDER BY 1, 2
      `)).rows;
      const before = await versions();
      assert.deepEqual(await syncPermissions(tx), {
        inserted: 0, updated: 0, unchanged: 13, obsolete: [],
        role: { id, status: "unchanged" }, assignments: { added: 0, retained: 13 },
      });
      assert.deepEqual(await snapshot(tx), first);
      assert.deepEqual(await versions(), before);
    });
    assert.deepEqual(await snapshot(db), { catalog: [], roles: [], grants: [] });
  }));

test("evolución, reparación del rol, obsoletos y roles configurables intactos", () =>
  withTestDatabase(async client => {
    await fixture(drizzle(client, { schema }), async tx => {
      // Simular la versión anterior sin el último permiso del catálogo actual.
      const [first, ...rest] = permissionCatalog;
      const added = rest.pop()!;
      const obsolete = "legacy." + randomUUID();
      await tx.insert(permissions).values([
        { ...first, name: "Anterior", description: "Anterior", module: "legacy" }, ...rest,
        { code: obsolete, name: "Retirado", module: "legacy" },
      ]);
      const [admin, custom] = await tx.insert(roles).values([
        { ...SYSTEM_ADMIN, isActive: false, name: "Anterior", description: null },
        { code: randomUUID(), name: "Configurado", isActive: true, isSystem: false },
      ]).returning();
      for (const role of [admin, custom]) {
        await tx.insert(rolePermissions).values([first.code, obsolete].map(permissionCode =>
          ({ roleId: role.id, permissionCode })));
      }
      const before = await snapshot(tx);
      const result = await syncPermissions(tx);
      assert.deepEqual(result, {
        inserted: 1, updated: 1, unchanged: 11, obsolete: [obsolete],
        role: { id: admin.id, status: "updated" }, assignments: { added: 12, retained: 2 },
      });
      const after = await snapshot(tx);
      assert.deepEqual(after.roles.find(r => r.id === custom.id), custom);
      const repaired = after.roles.find(r => r.id === admin.id)!;
      assert.deepEqual(repaired, { ...admin, ...SYSTEM_ADMIN, updatedAt: repaired.updatedAt });
      assert.deepEqual(after.catalog.find(p => p.code === first.code), first);
      assert.deepEqual(after.catalog.find(p => p.code === obsolete), before.catalog.find(p => p.code === obsolete));
      assert.ok(!isPermissionCode(obsolete));
      assert.equal(after.grants.filter(g => g.roleId === custom.id).length, 2);
      for (const grant of before.grants) {
        assert.deepEqual(after.grants.find(g => g.roleId === grant.roleId &&
          g.permissionCode === grant.permissionCode), grant);
      }
      assert.ok(after.grants.some(g => g.roleId === admin.id && g.permissionCode === added.code));
      await tx.delete(rolePermissions).where(and(eq(rolePermissions.roleId, admin.id),
        eq(rolePermissions.permissionCode, PERMISSIONS.USERS_CREATE)));
      assert.equal((await syncPermissions(tx)).assignments.added, 1);
      assert.deepEqual((await syncPermissions(tx)).obsolete, [obsolete]);
    });
  }));

test("colisión reservada revierte inserciones y correcciones de metadatos", () =>
  withTestDatabase(async client => {
    await fixture(drizzle(client, { schema }), async tx => {
      await tx.insert(permissions).values({ ...permissionCatalog[0], name: "Anterior" });
      await tx.insert(roles).values({ ...SYSTEM_ADMIN, isSystem: false });
      const before = await snapshot(tx);
      await assert.rejects(syncPermissions(tx), ReservedRoleConflict);
      assert.deepEqual(await snapshot(tx), before);
    });
  }));

test("dos conexiones TEST serializan la sincronización sin confirmar datos", () =>
  withTestDatabase(async first => withTestDatabase(async second => {
    const a = drizzle(first, { schema });
    const b = drizzle(second, { schema });
    const [{ pid }] = (await second.query("select pg_backend_pid() as pid")).rows;
    let waiting: Promise<void> | undefined;
    try {
      await fixture(a, async tx => {
        assert.equal((await syncPermissions(tx)).inserted, 13);
        waiting = fixture(b, async other => {
          assert.equal((await syncPermissions(other)).inserted, 13);
        });
        // Esperar a la liberación de A antes de recoger el resultado de B.
        void waiting.catch(() => {});
        const deadline = Date.now() + 5000;
        do {
          const { rows } = await first.query(
            `select pg_backend_pid() = any(pg_blocking_pids($1)) and exists (
               select 1 from pg_locks where pid = $1 and locktype = 'advisory' and not granted
             ) as blocked`, [pid]);
          if (rows[0].blocked) return;
          await new Promise(resolve => setTimeout(resolve, 20));
        } while (Date.now() < deadline);
        assert.fail("No se observó el bloqueo entre conexiones independientes.");
      });
    } finally {
      await waiting;
    }
    assert.deepEqual(await snapshot(a), { catalog: [], roles: [], grants: [] });
  })));
