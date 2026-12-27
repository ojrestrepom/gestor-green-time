import { prepare } from "./setup";
import assert from "node:assert/strict";
import test from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { fixture } from "./fixture";
import { catalogRequestLimit } from "../../src/server/auth/rate-limit";
import { initializeCatalogs } from "../../src/server/services/catalog-init.service";
import { auditLogs, currencies, productCategories, warehouses, warehouseLocations, unitsOfMeasure,
  rateLimits, rolePermissions } from "../../src/server/db/schema";

test("Catálogos en TEST: acceso, jerarquía, ubicaciones, moneda y auditoría", async () => {
  const origin = "https://127.0.0.1:44881";
  const { pool, env } = await prepare(origin);
  try {
    const { POST } = await import("../../src/app/api/catalogs/route");
    const login = (await import("../../src/app/api/auth/sign-in/route")).POST;
    await fixture(pool, env, async ({ db, admin, initial, adminId, register }) => {
      const rollback = new Error("Reversión de la inicialización sintética");
      await assert.rejects(db.transaction(async tx => {
        assert.deepEqual(await initializeCatalogs(tx), { addedUnits: 10, addedCurrencies: 3 });
        await tx.update(unitsOfMeasure).set({ code: "TEST" }).where(eq(unitsOfMeasure.code, "KG"));
        assert.deepEqual(await initializeCatalogs(tx), { addedUnits: 0, addedCurrencies: 0 });
        assert.equal(await tx.$count(unitsOfMeasure, eq(unitsOfMeasure.code, "TEST")), 1);
        assert.equal(await tx.$count(auditLogs, eq(auditLogs.action, "catalogs.initialized")), 13);
        assert.equal((await tx.select().from(currencies).where(eq(currencies.isBase, true)))[0].code, "COP");
        throw rollback;
      }), error => error === rollback);
      const request = (body: unknown, cookie = "") => new Request(origin + "/api/catalogs", {
        method: "POST", headers: { origin, cookie, "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const response = await login(request({ email: admin, password: initial }));
      const cookie = response.headers.getSetCookie()[0].split(";")[0];
      await register(cookie);
      async function call(body: unknown, status = 200) {
        const result = await POST(request(body, cookie));
        assert.equal(result.status, status);
        return (await result.json()).data;
      }
      const list = { action: "list", page: 1, status: "all", search: "" };
      const catalog = "product-categories";
      const category = (code: string, parentId: string | null = null) => ({ code, name: code, parentId });
      try {
        const a = await call({ action: "create", catalog, input: category("A") }, 201);
        const b = await call({ action: "create", catalog, input: category("B", a.id) }, 201);
        await call({ action: "update", catalog, id: a.id, input: category("A", b.id) }, 409);
        await call({ action: "update", catalog, id: b.id, input: category("B2", a.id) });
        await call({ action: "status", catalog, id: b.id, active: false });
        const filtered = await call({ ...list, catalog, search: "b2", status: "inactive" });
        assert.equal(filtered.categories.length, 2);
        assert.equal(filtered.items[0].id, b.id);
        assert.equal(await db.$count(auditLogs, eq(auditLogs.entityId, b.id)), 3);
        const { id: warehouseId } = await call({ action: "create", catalog: "warehouses",
          input: { code: "W", name: "TEST", kind: "VIRTUAL" } }, 201);
        const locations = await call({ ...list, catalog: "locations", warehouseId });
        assert.equal(locations.items.length, 1);
        assert.equal(locations.items[0].isGeneral, true);
        assert.equal(await db.$count(auditLogs, eq(auditLogs.entityId, locations.items[0].id)), 1);
        const create = (code: string) => call({ action: "create", catalog: "currencies",
          input: { code, name: code, symbol: "$", decimalPlaces: 2 } }, 201);
        await call({ action: "create", catalog: "currencies",
          input: { code: "ZZZ", name: "TEST", symbol: "$", decimalPlaces: 2 } }, 400);
        const first = await create("COP"), second = await create("USD");
        const base = (id: string) => call({ action: "base", catalog: "currencies", id });
        await base(first.id);
        await base(second.id);
        await call({ action: "status", catalog: "currencies", id: second.id, active: false }, 409);
        assert.equal((await db.select().from(currencies).where(eq(currencies.isBase, true)))[0].id, second.id);
        const [grant] = await db.select().from(rolePermissions).where(eq(rolePermissions.permissionCode, "catalogs.read"));
        await db.delete(rolePermissions).where(and(eq(rolePermissions.roleId, grant.roleId),
          eq(rolePermissions.permissionCode, "catalogs.read")));
        await call({ ...list, catalog }, 403);
        await call({ action: "create", catalog, input: category("C") }, 403);
      } finally {
        const keys = ["list", "create", "update", "base", "status"].map(a => catalogRequestLimit(env, a).key);
        await db.delete(rateLimits).where(inArray(rateLimits.key, keys));
        await db.delete(auditLogs).where(and(eq(auditLogs.actorId, adminId), eq(auditLogs.entityType, "catalog")));
        for (const table of [warehouseLocations, warehouses, currencies, productCategories]) {
          await db.delete(table).where(eq(table.createdBy, adminId));
        }
      }
    });
  } finally {
    await pool.end();
  }
});
