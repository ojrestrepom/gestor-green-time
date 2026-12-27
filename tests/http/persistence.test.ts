import { prepare } from "./setup";
import { fork } from "node:child_process";
import { once } from "node:events";
import { request } from "node:https";
import { mkdtemp, readFile, readdir, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { and, eq, inArray } from "drizzle-orm";
import { fixture } from "./fixture";
import { productRequestLimit } from "../../src/server/auth/rate-limit";
import { auditLogs, products, productCodes, productCategories, unitsOfMeasure, rateLimits, currencies,
  productFiles, productSpecifications, rolePermissions, userRoles, productBoms, productBomItems } from "../../src/server/db/schema";
import { initialCapabilities } from "../../src/constants/products";

async function launch(base: string) {
  const child = fork("tests/http/server.ts", [], {
    silent: true, execArgv: ["--import", "tsx"],
    env: { ...process.env, NODE_TEST_CONTEXT: undefined, NODE_ENV: "production", BETTER_AUTH_SECRETS: "",
      NEXT_TELEMETRY_DISABLED: "1", GREEN_TIME_STORAGE_ROOT: base },
  });
  child.stdout?.resume();
  child.stderr?.resume();
  const exit = once(child, "exit");
  try {
    let ready;
    do {
      [ready] = await Promise.race([once(child, "message", { signal: AbortSignal.timeout(30000) }),
        exit.then(() => { throw new Error("El servidor terminó antes de iniciar."); })]);
    } while (!ready?.origin);
    const { origin, cert } = ready;
    assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/);
    return { origin, cert, async stop() {
      if (child.connected) child.send("stop");
      const timer = setTimeout(() => child.kill(), 5000);
      const [code] = await exit;
      clearTimeout(timer);
      assert.equal(code, 0);
    } };
  } catch (error) {
    child.kill();
    throw error;
  }
}

test("Persistencia HTTPS en TEST tras reiniciar la misma compilación", { timeout: 120000 }, async () => {
  const build = () => readFile(".next/BUILD_ID", "utf8");
  const original = await build();
  const base = await mkdtemp(join(tmpdir(), "green-time-https-"));
  const root = join(base, "TEST");
  const { pool, env } = await prepare("https://127.0.0.1");
  let server: Awaited<ReturnType<typeof launch>> | undefined;
  let cookie = "";

  async function send(path: string, body?: object, status = 200, file?: [string, string], token = cookie) {
    assert.ok(server);
    const { origin, cert } = server;
    const response = await new Promise<import("node:http").IncomingMessage>((resolve, reject) => {
      const req = request(origin + path, {
        ca: cert, method: body ? "POST" : "GET", agent: false,
        headers: { cookie: token, origin, ...(file ? { "content-type": file[0], "x-file-name": file[1] } :
          body ? { "content-type": "application/json" } : {}) },
      }, resolve);
      req.on("error", reject);
      req.setTimeout(15000, () => req.destroy());
      req.end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
    });
    const chunks: Buffer[] = [];
    for await (const chunk of response) chunks.push(chunk);
    assert.equal(response.statusCode, status, path + " · HTTP " + response.statusCode);
    assert.match(response.headers["cache-control"] ?? "", /no-store/, path);
    return { headers: response.headers, bytes: Buffer.concat(chunks) };
  }
  const api = "/api/products";
  async function post(body: object, suffix = "", status = 200, file?: [string, string]) {
    return JSON.parse((await send(api + suffix, body, status, file)).bytes.toString()).data;
  }

  try {
    server = await launch(base);
    await fixture(pool, env, async ({ db, admin, initial, adminId, register }) => {
      const stamp = { createdBy: adminId, updatedBy: adminId };
      try {
        const login = await send("/api/auth/sign-in", { email: admin, password: initial });
        cookie = login.headers["set-cookie"]![0].split(";")[0];
        await register(cookie);
        const [category] = await db.insert(productCategories).values({ ...stamp, code: "CAT", name: "TEST" }).returning();
        const [unit] = await db.insert(unitsOfMeasure).values({ ...stamp, code: "UN", name: "TEST",
          symbol: "u", magnitude: "COUNT", allowsFractions: false }).returning();
        const [money] = await db.insert(currencies).values({ ...stamp, code: "COP", name: "TEST",
          symbol: "$", decimalPlaces: 2, isBase: true }).returning();
        const input = { name: "Resultado", categoryId: category.id, baseUnitId: unit.id };
        const { id } = await post({ action: "create", code: "SALIDA", input }, "", 201);
        const { id: componentId } = await post({ action: "create", code: "PIEZA", input: { ...input, name: "Pieza" } }, "", 201);
        const spec = { name: "Largo", value: "10", unit: "mm", sortOrder: 1 };
        const save = (data: object) => post({ id, ...data }, "/information");
        await save({ action: "specification", specificationId: null, input: spec });
        await save({ action: "price", baseUnitId: unit.id,
          price: { referenceSalePrice: "10.25", saleCurrencyId: money.id, salePriceIncludesTax: false } });
        const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "green" } }).png().toBuffer();
        const start = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n";
        const pdf = Buffer.from(start + "xref\n0 2\n0000000000 65535 f \n0000000009 00000 n \n" +
          "trailer\n<< /Size 2 /Root 1 0 R >>\nstartxref\n" + start.length + "\n%%EOF");
        const upload = "/files?productId=" + id;
        const image = await post(png, upload, 200, ["image/png", "imagen.png"]);
        const document = await post(pdf, upload, 200, ["application/pdf", "ficha.pdf"]);
        await save({ action: "primary", fileId: image.id });
        const url = (key: string) => api + "/files/" + key + "?productId=" + id;
        async function verify(name: string) {
          const list = await post({ action: "list", page: 1, categoryId: null, capabilities: [], search: "SALIDA", status: "all" });
          assert.equal(list.items[0].primaryImageId, image.id);
          assert.equal(list.items[0].name, name);
          const detail = await post({ action: "detail", id });
          assert.equal(detail.product.name, name);
          assert.equal(detail.specifications[0].value, spec.value);
          assert.equal(detail.referenceSalePrice, "10.25");
          const thumb = await send(url(image.id) + "&thumbnail=1");
          assert.equal((await sharp(thumb.bytes).metadata()).width, 112);
          assert.deepEqual((await send(url(image.id))).bytes, png);
          const download = await send(url(document.id));
          assert.match(download.headers["content-disposition"] ?? "", /attachment/);
          assert.deepEqual(download.bytes, pdf);
        }
        await verify(input.name);
        await send(url(document.id), undefined, 401, undefined, "");
        await post({ action: "update", id, input: { ...input, description: null, ...initialCapabilities,
          name: "Actualizado", isManufacturable: true } });
        const { bomId } = await post({ action: "create", productId: id, outputQuantity: "2",
          unitId: unit.id, description: null }, "/boms");
        await post({ action: "item", bomId, itemId: null, componentId, unitId: unit.id,
          quantity: "4", notes: null, sortOrder: 1 }, "/boms");
        await post({ action: "publish", bomId }, "/boms");
        const [role] = await db.select().from(userRoles).where(eq(userRoles.userId, adminId));
        const [grant] = await db.delete(rolePermissions).where(and(eq(rolePermissions.roleId, role.roleId),
          eq(rolePermissions.permissionCode, "products.read"))).returning();
        await send(url(image.id), undefined, 403);
        await send(url(document.id), undefined, 403);
        await send(api, { action: "detail", id }, 403);
        await db.insert(rolePermissions).values(grant);
        async function verifyPublished() {
          await verify("Actualizado");
          const { selected } = await post({ action: "list", productId: id }, "/boms");
          assert.equal(selected.id, bomId);
          assert.equal(selected.status, "ACTIVE");
          assert.equal(selected.items[0].componentId, componentId);
          assert.equal(selected.items[0].quantity, "4");
          for (const [path, content] of [["/products/" + id, "Centro de ayuda"], ["/help", "Primeros pasos"],
            ["/help/composition", "Cantidad de salida"]]) {
            assert.ok((await send(path)).bytes.toString().includes(content), path);
          }
        }
        await verifyPublished();
        await server!.stop();
        server = undefined;
        assert.equal(await build(), original);
        server = await launch(base);
        await verifyPublished();
        assert.equal(await build(), original);
      } finally {
        const keys = ["list", "detail", "create", "update", "price", "specification", "upload", "primary",
          "bom-create", "bom-item", "bom-publish", "bom-list"].map(action => productRequestLimit(env, action).key);
        await db.transaction(async tx => {
          await tx.delete(rateLimits).where(inArray(rateLimits.key, keys));
          await tx.delete(auditLogs).where(and(eq(auditLogs.actorId, adminId),
            inArray(auditLogs.entityType, ["product", "product_bom"])));
          for (const table of [productBomItems, productBoms, productFiles, productSpecifications, productCodes,
            products, currencies, productCategories, unitsOfMeasure]) await tx.delete(table).where(eq(table.createdBy, adminId));
        });
      }
    });
  } finally {
    await pool.end();
    try { await server?.stop(); } finally {
      for (const name of await readdir(root).catch(() => [])) await unlink(join(root, name));
      await rmdir(root).catch(() => {});
      await rmdir(base);
    }
  }
});
