import { prepare } from "./setup";
import assert from "node:assert/strict";
import test from "node:test";
import { and, eq, inArray, sql } from "drizzle-orm";
import { fixture } from "./fixture";
import { productRequestLimit } from "../../src/server/auth/rate-limit";
import { auditLogs, products, productCodes, productCategories, unitsOfMeasure, rateLimits,
  rolePermissions, userRoles } from "../../src/server/db/schema";
import { initialCapabilities } from "../../src/constants/products";

test("Productos en TEST: códigos, permisos, auditoría, selectores y CSV", async () => {
  const origin = "https://127.0.0.1:44881";
  const { pool, env } = await prepare(origin);
  try {
    const { POST } = await import("../../src/app/api/products/route");
    const download = (await import("../../src/app/api/products/export/route")).POST;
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
        assert.equal(result.status, status);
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
        await revoke("catalogs.read");
        const input = { name: '=TEST,"1"', categoryId: category.id, baseUnitId: unit.id };
        const create = { action: "create", code: null, input };
        const filters = { status: "all", categoryId: null, capabilities: [], search: "" };
        const list = { ...filters, action: "list", page: 1 };
        assert.equal((await call(list)).units[0].id, unit.id);
        await call({ ...create, input: { ...input, tracksInventory: false, requiresSerialNumber: true } }, 400);
        const n = (await db.execute(sql`select nextval('product_code_seq')::text as n`)).rows[0].n;
        const reserved = "PRD-" + String(BigInt(String(n)) + BigInt(1)).padStart(5, "0");
        await call({ ...create, code: reserved }, 201);
        const [a, b] = await Promise.all([call(create, 201), call(create, 201)]);
        const detail = (id: string) => call({ action: "detail", id });
        const first = (await detail(a.id)).product;
        assert.match(first.currentCode, /^PRD-\d{5,}$/);
        assert.equal(new Set([reserved, first.currentCode, (await detail(b.id)).product.currentCode]).size, 3);
        assert.equal(first.tracksInventory, true);
        const change = { action: "code", id: a.id, code: "  pieza_1.a  " };
        await call(change);
        const found = await call({ ...list, search: first.currentCode });
        assert.equal(found.items[0].id, a.id);
        assert.equal(found.items[0].historical, first.currentCode);
        assert.equal(found.items[0].currentCode, "PIEZA_1.A");
        assert.deepEqual((await detail(a.id)).history, [first.currentCode]);
        await call({ ...create, code: first.currentCode }, 409);
        await call({ ...change, id: b.id }, 409);
        const update = { action: "update", id: a.id, input: { ...input, description: null, ...initialCapabilities, isSellable: true } };
        await call(update);
        await call({ ...update, input: { ...update.input, currentCode: "OTRO" } }, 400);
        const csv = await download(request({ ...filters, capabilities: ["isSellable"] }, cookie));
        assert.equal(csv.status, 200);
        const content = await csv.text();
        assert.ok(content.includes('"\'=TEST,""1"""') && content.includes("PIEZA_1.A") && !content.includes(reserved));
        await call({ action: "status", id: a.id, active: false });
        assert.equal((await call({ ...list, status: "inactive" })).total, 1);
        assert.equal(await db.$count(auditLogs, and(eq(auditLogs.entityId, a.id), eq(auditLogs.actorId, adminId))), 4);
        await revoke("products.change-code");
        await call({ ...change, code: "OTRO" }, 403);
        await revoke("products.read");
        await call(list, 403);
        await call(create, 403);
        assert.equal((await download(request(filters, cookie))).status, 403);
      } finally {
        const keys = ["list", "detail", "create", "update", "code", "status", "export"].map(a => productRequestLimit(env, a).key);
        await db.transaction(async tx => {
          await tx.delete(rateLimits).where(inArray(rateLimits.key, keys));
          await tx.delete(auditLogs).where(and(eq(auditLogs.actorId, adminId), eq(auditLogs.entityType, "product")));
          await tx.delete(productCodes).where(eq(productCodes.createdBy, adminId));
          await tx.delete(products).where(eq(products.createdBy, adminId));
          await tx.delete(productCategories).where(eq(productCategories.createdBy, adminId));
          await tx.delete(unitsOfMeasure).where(eq(unitsOfMeasure.createdBy, adminId));
        });
      }
    });
  } finally {
    await pool.end();
  }
});
