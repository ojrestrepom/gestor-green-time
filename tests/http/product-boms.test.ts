import { prepare } from "./setup";
import assert from "node:assert/strict";
import test from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { fixture } from "./fixture";
import { catalogRequestLimit, productRequestLimit } from "../../src/server/auth/rate-limit";
import { auditLogs, products, productCodes, productCategories, unitsOfMeasure, rateLimits,
  rolePermissions, userRoles, productBoms, productBomItems } from "../../src/server/db/schema";
import { initialCapabilities } from "../../src/constants/products";

test("Composiciones en TEST: cantidades, historial, publicaciones concurrentes y permisos", async () => {
  const origin = "https://127.0.0.1:44881";
  const { pool, env } = await prepare(origin);
  try {
    const { POST } = await import("../../src/app/api/products/boms/route");
    const product = (await import("../../src/app/api/products/route")).POST;
    const catalog = (await import("../../src/app/api/catalogs/route")).POST;
    const login = (await import("../../src/app/api/auth/sign-in/route")).POST;
    await fixture(pool, env, async ({ db, admin, initial, adminId, register }) => {
      const request = (body: unknown, cookie = "") => new Request(origin + "/api/products", {
        method: "POST", headers: { origin, cookie, "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const response = await login(request({ email: admin, password: initial }));
      const cookie = response.headers.getSetCookie()[0].split(";")[0];
      await register(cookie);
      async function call(body: unknown, status = 200) {
        const result = await POST(request(body, cookie));
        assert.equal(result.status, status, JSON.stringify(body));
        return (await result.json()).data;
      }
      const [role] = await db.select().from(userRoles).where(eq(userRoles.userId, adminId));
      const revoke = async (code: string) => db.delete(rolePermissions).where(and(
        eq(rolePermissions.roleId, role.roleId), eq(rolePermissions.permissionCode, code)));
      const stamp = { createdBy: adminId, updatedBy: adminId };
      try {
        const [category] = await db.insert(productCategories).values({ ...stamp, code: "CAT", name: "TEST" }).returning();
        const [unit] = await db.insert(unitsOfMeasure).values({ ...stamp, code: "UN", name: "TEST",
          symbol: "u", magnitude: "COUNT", allowsFractions: false }).returning();

        const [mass] = await db.insert(unitsOfMeasure).values({ ...stamp, code: "KG", name: "Masa",
          symbol: "kg", magnitude: "MASS", allowsFractions: true }).returning();
        const [a, b, c, d] = await db.transaction(async tx => {
          const rows = await tx.insert(products).values(["A", "B", "C", "D"].map(code => ({
            ...stamp, currentCode: code, name: code, categoryId: category.id, baseUnitId: code === "D" ? mass.id : unit.id,
          }))).returning();
          await tx.insert(productCodes).values(rows.map(r => ({ productId: r.id, code: r.currentCode, createdBy: adminId })));
          return rows;
        });
        const create = (productId: string) => ({ action: "create", productId, outputQuantity: "2", unitId: unit.id, description: null });
        const item = (bomId: string, componentId: string) => ({ action: "item", itemId: null, bomId, componentId,
          unitId: unit.id, quantity: "1", notes: null, sortOrder: 1 });
        const publish = (bomId: string) => ({ action: "publish", bomId });
        const race = async (bodies: object[]) => {
          const results = await Promise.all(bodies.map(body => POST(request(body, cookie))));
          assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
          return results.findIndex(r => r.status === 200);
        };
        await call({ ...create(a.id), outputQuantity: "0" }, 400);
        await call({ ...create(a.id), outputQuantity: "1.5" }, 409);
        await race([create(a.id), create(a.id)]);
        const view = (bomId?: string) => call({ action: "list", productId: a.id, bomId });
        const first = (await view()).selected;
        assert.equal(first.version, 1);
        await call(publish(first.id), 409);
        await call(item(first.id, a.id), 409);
        await call({ ...item(first.id, b.id), quantity: "0.5" }, 409);
        await call(item(first.id, b.id));
        await call(item(first.id, b.id), 409);
        const fractional = { ...item(first.id, d.id), unitId: mass.id, quantity: "0,25" };
        await call(fractional);
        const original = (await view()).selected.items.find((i: { componentId: string }) => i.componentId === d.id);
        await call({ ...fractional, itemId: original.id, sortOrder: 2, notes: "TEST" });
        await db.update(products).set({ isActive: false }).where(eq(products.id, d.id));
        await call(publish(first.id), 409);
        await db.update(products).set({ isActive: true }).where(eq(products.id, d.id));
        await call(publish(first.id));
        await call({ ...fractional, itemId: original.id }, 409);
        await call({ action: "remove", bomId: first.id, itemId: original.id }, 409);
        await call({ ...publish(first.id), outputQuantity: "9" }, 400);
        const changeUnit = { action: "update", id: d.id, input: { ...initialCapabilities, name: d.name,
          description: null, categoryId: category.id, baseUnitId: unit.id } };
        assert.equal((await product(request(changeUnit, cookie))).status, 409);
        const editUnit = (allowsFractions: boolean) => catalog(request({ action: "update", catalog: "units-of-measure",
          id: mass.id, input: { name: "Masa nueva", symbol: "K", code: "KG2", magnitude: "MASS", allowsFractions } }, cookie));
        assert.equal((await editUnit(false)).status, 409);
        assert.equal((await editUnit(true)).status, 200);
        const copy = { action: "copy", bomId: first.id };
        const second = (await call(copy)).bomId;
        await call(copy, 409);
        const draft = (await view(second)).selected;
        assert.equal(draft.version, 2);
        assert.equal(draft.items[1].notes, "TEST");
        assert.notEqual(draft.items[1].id, original.id);
        await call({ action: "remove", bomId: second, itemId: draft.items[1].id });
        await call({ action: "update", bomId: second, outputQuantity: "3", description: "TEST", unitId: unit.id });
        const locker = await pool.connect();
        try {
          await locker.query("begin");
          await locker.query("lock table audit_logs in access exclusive mode");
          const failed = await POST(request(publish(second), cookie));
          assert.ok(failed.status >= 500);
        } finally {
          await locker.query("rollback");
          locker.release();
        }
        assert.equal((await view()).selected.id, first.id);
        assert.equal((await view(second)).selected.status, "DRAFT");
        await call(publish(second));
        const archived = (await view(first.id)).selected;
        assert.equal(archived.status, "ARCHIVED");
        assert.equal(archived.items[1].quantity, "0.25");
        assert.equal(archived.items[1].unit.unitCode, "KG");
        assert.equal((await view()).selected.outputQuantity, "3");
        await call(publish(first.id), 409);
        const third = (await call(copy)).bomId;
        assert.equal((await view(third)).selected.version, 3);
        assert.equal((await product(request(changeUnit, cookie))).status, 200);
        assert.equal((await view(first.id)).selected.items[1].unit.unitSymbol, "kg");

        // A → B está vigente. Solo una de B → C y C → A puede confirmarse.
        const left = (await call(create(b.id))).bomId;
        const right = (await call(create(c.id))).bomId;
        await call(item(left, c.id));
        await call(item(right, a.id));
        const candidates = [publish(left), publish(right)];
        const winner = await race(candidates);
        await call(candidates[1 - winner], 409);
        assert.equal(await db.$count(productBoms, eq(productBoms.status, "ACTIVE")), 2);
        assert.equal(await db.$count(auditLogs, eq(auditLogs.action, "boms.published")), 3);
        assert.equal(await db.$count(auditLogs, eq(auditLogs.action, "boms.archived")), 1);
        await revoke("products.publish-boms");
        await call(publish(third), 403);
        await revoke("products.manage-boms");
        await call(item(third, c.id), 403);
        await view();
        await revoke("products.read");
        await call({ action: "list", productId: a.id }, 403);
      } finally {
        const keys = ["list", "create", "copy", "update", "item", "remove", "publish"]
          .map(action => productRequestLimit(env, "bom-" + action).key);
        keys.push(productRequestLimit(env, "update").key, catalogRequestLimit(env, "update").key);
        await db.transaction(async tx => {
          await tx.delete(rateLimits).where(inArray(rateLimits.key, keys));
          await tx.delete(auditLogs).where(and(eq(auditLogs.actorId, adminId),
            inArray(auditLogs.entityType, ["product_bom", "product", "catalog"])));
          for (const table of [productBomItems, productBoms, productCodes, products, productCategories, unitsOfMeasure]) {
            await tx.delete(table).where(eq(table.createdBy, adminId));
          }
        });
      }
    });
  } finally {
    await pool.end();
  }
});
