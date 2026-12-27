import { prepare } from "./setup";
import assert from "node:assert/strict";
import test from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { fixture } from "./fixture";
import { productRequestLimit } from "../../src/server/auth/rate-limit";
import { auditLogs, products, productCodes, productCategories, unitsOfMeasure, rateLimits,
  rolePermissions, userRoles } from "../../src/server/db/schema";
import { mkdtemp, readdir, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { currencies, productFiles, productSpecifications } from "../../src/server/db/schema";

test("Ficha en TEST: mínimos, precios, especificaciones, archivos privados y compensación", async () => {
  const origin = "https://127.0.0.1:44881";
  const { pool, env } = await prepare(origin);
  const base = await mkdtemp(join(tmpdir(), "green-time-files-"));
  const root = join(base, "TEST");
  process.env.GREEN_TIME_STORAGE_ROOT = base;
  try {
    const { POST } = await import("../../src/app/api/products/route");
    const information = (await import("../../src/app/api/products/information/route")).POST;
    const upload = (await import("../../src/app/api/products/files/route")).POST;
    const { GET } = await import("../../src/app/api/products/files/[id]/route");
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
        const [money] = await db.insert(currencies).values({ ...stamp, code: "COP", name: "TEST",
          symbol: "$", decimalPlaces: 2, isBase: true }).returning();
        const input = { name: "TEST", categoryId: category.id, baseUnitId: unit.id };
        const { id } = await call({ action: "create", code: "SYNTHETIC", input }, 201);
        const detail = () => call({ action: "detail", id });
        async function save(fields: object, status = 200) {
          const result = await information(request({ ...fields, id }, cookie));
          assert.equal(result.status, status, JSON.stringify(fields));
        }
        const minimum = { action: "minimum", baseUnitId: unit.id, minimumStock: "0" };
        assert.equal((await detail()).minimumStock, null);
        await save(minimum);
        assert.equal((await detail()).minimumStock, "0");
        await save(minimum, 409);
        await save({ ...minimum, minimumStock: "1.2" }, 409);
        await save({ ...minimum, minimumStock: null });
        const price = { referenceSalePrice: "123456789012345678.12", saleCurrencyId: money.id, salePriceIncludesTax: false };
        const commercial = { action: "price", baseUnitId: unit.id, price };
        await save({ ...commercial, price: { ...price, salePriceIncludesTax: null } }, 400);
        await save({ ...commercial, price: { ...price, referenceSalePrice: "1.123" } }, 409);
        await save(commercial);
        assert.equal((await detail()).referenceSalePrice, price.referenceSalePrice);
        await call({ action: "update", id, input: { ...input, description: null, ...price,
          isPurchasable: false, isManufacturable: false, isSellable: false, tracksInventory: true, requiresSerialNumber: false } }, 400);
        await save({ ...commercial, price: null });
        assert.equal((await detail()).salePriceIncludesTax, null);
        await save({ ...minimum, ...price }, 400);
        const spec = { name: "Largo", value: "10", unit: "mm", sortOrder: 2 };
        await save({ action: "specification", specificationId: null, input: spec });
        const specificationId = (await detail()).specifications[0].id;
        await save({ action: "specification", specificationId, input: { ...spec, sortOrder: 1 } });
        assert.equal((await detail()).specifications[0].sortOrder, 1);
        await save({ action: "remove-specification", specificationId });
        assert.equal((await detail()).specifications.length, 0);
        const image = sharp({ create: { width: 10, height: 10, channels: 3, background: "green" } });
        const png = await image.png().toBuffer();
        async function send(bytes: Buffer, name = "foto.png", type = "image/png", status = 200) {
          const result = await upload(new Request(origin + "/api/products/files?productId=" + id, {
            method: "POST", headers: { origin, cookie, "Content-Type": type, "X-File-Name": encodeURIComponent(name) },
            body: new Uint8Array(bytes),
          }));
          assert.equal(result.status, status, name);
          return (await result.json()).data?.id;
        }
        const get = (fileId: string, token = cookie, productId = id) => GET(
          new Request(origin + "/api/products/files/" + fileId + "?productId=" + productId, { headers: { cookie: token } }),
          { params: Promise.resolve({ id: fileId }) });
        await send(png, "../foto.png", "image/png", 400);
        await send(png, "foto.jpg", "image/jpeg", 400);
        await send(Buffer.alloc(10485761), "grande.png", "image/png", 413);
        await send(Buffer.alloc(26214401), "grande.pdf", "application/pdf", 413);
        await send(Buffer.from("%PDF-1.4"), "corte.pdf", "application/pdf", 400);
        const locker = await pool.connect();
        try {
          await locker.query("begin");
          await locker.query("lock table product_files in access exclusive mode");
          const failed = await upload(new Request(origin + "/api/products/files?productId=" + id, {
            method: "POST", headers: { origin, cookie, "Content-Type": "image/png", "X-File-Name": "test.png" },
            body: new Uint8Array(png),
          }));
          assert.ok(failed.status >= 500);
        } finally {
          await locker.query("rollback");
          locker.release();
        }
        assert.deepEqual(await readdir(root), []);
        const a = await send(png);
        const b = await send(await image.webp().toBuffer(), "test.webp", "image/webp");
        const thumb = await GET(new Request(origin + "/api/products/files/" + a + "?productId=" + id + "&thumbnail=1",
          { headers: { cookie } }), { params: Promise.resolve({ id: a }) });
        assert.equal(thumb.headers.get("Content-Type"), "image/webp");
        const jpeg = await send(await image.jpeg().toBuffer(), "test.jpg", "image/jpeg");
        const start = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n";
        const pdf = await send(Buffer.from(start + "xref\n0 2\n0000000000 65535 f \n0000000009 00000 n \n" +
          "trailer\n<< /Size 2 /Root 1 0 R >>\nstartxref\n" + start.length + "\n%%EOF"), "ficha.pdf", "application/pdf");
        assert.match((await get(pdf)).headers.get("Content-Disposition") ?? "", /attachment/);
        assert.equal((await get(a, "")).status, 401);
        assert.equal((await get(a, cookie, category.id)).status, 404);
        assert.deepEqual(Buffer.from(await (await get(a)).arrayBuffer()), png);
        await save({ action: "primary", fileId: pdf }, 409);
        await save({ action: "primary", fileId: a });
        await save({ action: "primary", fileId: b });
        const files = (await detail()).files;
        assert.equal(files.filter((f: { isPrimary: boolean }) => f.isPrimary).length, 1);
        assert.ok(!("storageKey" in files[0]));
        const listing = await call({ action: "list", page: 1, categoryId: null, capabilities: [], search: "", status: "all" });
        assert.equal(listing.items[0].primaryImageId, b);
        for (const fileId of [a, b, jpeg, pdf]) await save({ action: "remove-file", fileId });
        assert.equal((await get(a)).status, 404);
        assert.deepEqual(await readdir(root), []);
        assert.equal(await db.$count(auditLogs, eq(auditLogs.action, "products.file-changed")), 8);
        await revoke("products.manage-prices");
        await save(commercial, 403);
        await revoke("products.manage-files");
        await send(png, "foto.png", "image/png", 403);
        await save(minimum);
      } finally {
        const keys = ["list", "detail", "create", "update", "minimum", "price", "specification", "remove-specification",
          "upload", "primary", "remove-file"].map(a => productRequestLimit(env, a).key);
        await db.transaction(async tx => {
          await tx.delete(rateLimits).where(inArray(rateLimits.key, keys));
          await tx.delete(auditLogs).where(and(eq(auditLogs.actorId, adminId), eq(auditLogs.entityType, "product")));
          for (const table of [productFiles, productSpecifications, productCodes, products, currencies, productCategories, unitsOfMeasure]) {
            await tx.delete(table).where(eq(table.createdBy, adminId));
          }
        });
      }
    });
  } finally {
    await pool.end();
    for (const name of await readdir(root).catch(() => [])) await unlink(join(root, name));
    await rmdir(root).catch(() => {});
    await rmdir(base);
  }
});
