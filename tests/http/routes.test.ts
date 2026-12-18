import { prepare } from "./setup";
import assert from "node:assert/strict";
import test from "node:test";
import { eq, inArray, sql } from "drizzle-orm";
import { fixture, codes, password, profile } from "./fixture";
import { users, sessions, rateLimits, permissions, roles, rolePermissions, auditLogs } from "../../src/server/db/schema";
import { counterKey, cleanExpiredAuthLimits } from "../../src/server/auth/rate-limit";

const origin = "https://127.0.0.1:44881";
test("Rutas de autenticación en TEST", { timeout: 90000 }, async t => {
  const { pool, env } = await prepare(origin);
  let stage = "preparación";
  try {
    const routes = {
      "sign-in": (await import("../../src/app/api/auth/sign-in/route")).POST,
      "sign-out": (await import("../../src/app/api/auth/sign-out/route")).POST,
      "change-password": (await import("../../src/app/api/auth/change-password/route")).POST,
      session: (await import("../../src/app/api/auth/session/route")).GET,
    };
    await fixture(pool, env, async ({ db, admin, adminId, initial, other, missing, register, create, roleIds, obsolete }) => {
      const check = async (label: string, run: () => Promise<void>) => {
        stage = label;
        let ok = false;
        await t.test(label, async () => {
          try { await run(); ok = true; } catch (e) {
            const trace = e instanceof Error ? e.stack?.split("\n").find(line => line.includes("routes.test.ts:")) : "";
            throw new Error("Fallo de ruta " + (trace?.match(/routes.test.ts:\d+/)?.[0] ?? ""));
          }
        });
        assert.ok(ok);
      };
      async function call(op: keyof typeof routes, expected: number, cookie = "", body?: unknown,
        extra = {}, query = "") {
        const response = await routes[op](new Request(origin + "/api/auth/" + op + query, {
          method: op === "session" ? "GET" : "POST", headers: { origin, cookie, "content-type": "application/json", ...extra },
          body: typeof body === "string" ? body : JSON.stringify(body),
        }));
        assert.equal(response.status, expected);
        assert.equal(response.headers.get("cache-control"), "no-store");
        const json = await response.json();
        const cookies = response.headers.getSetCookie();
        if (expected !== 200) {
          assert.ok(!json.ok && !cookies.length);
          if (expected === 429) assert.ok(Number(response.headers.get("retry-after")) > 0);
        }
        return { json, cookies };
      }
      const login = async (email: string, value: string) => {
        const { json, cookies } = await call("sign-in", 200, "", { email, password: value });
        assert.deepEqual(json, { ok: true, data: { authenticated: true } });
        const cookie = cookies[0].split(";")[0];
        await register(cookie);
        return cookie;
      };
      const status = async (cookie: string, value: string) =>
        assert.deepEqual((await call("session", 200, cookie)).json, { ok: true, data: { status: value } });
      const key = (op: keyof typeof routes) => eq(rateLimits.key, counterKey(env, op, "global"));
      const setCount = (op: keyof typeof routes, count: number) =>
        db.update(rateLimits).set({ count, lastRequest: Date.now() + 60000 }).where(key(op));
      const account = eq(rateLimits.key, counterKey(env, "sign-in", "account", other));
      const edit = (data: Partial<typeof users.$inferInsert>) => db.update(users).set(data).where(eq(users.email, other));
      let a = "", b = "", c = "", temp = "", id = "";
      const next = password();
      await check("Origen antes del consumo, Fetch Metadata y contratos estrictos", async () => {
        for (const op of ["sign-in", "sign-out", "change-password"] as const) {
          await call(op, 403, "", undefined, { origin: "null" });
        }
        await call("session", 403, "", undefined, { "sec-fetch-site": "cross-site" });
        assert.equal(await db.$count(rateLimits), 0);
        await call("sign-in", 400, "", "{");
        await call("sign-in", 413, "", "x".repeat(8193));
        await call("sign-in", 415, "", "{}", { "content-type": "text/plain" });
        await call("sign-in", 400, "", { email: admin, password: initial, rememberMe: true });
        await call("sign-out", 400, "", { userId: adminId });
        await call("sign-out", 400, "", undefined, {}, "?sessionId=1");
        await call("session", 400, "", undefined, {}, "?userId=1");
        await call("change-password", 400, "", { currentPassword: initial, newPassword: next, userId: adminId });
        await call("change-password", 401, "", { currentPassword: initial, newPassword: next });
      });
      await check("Credencial definitiva y última entrada sin renovación", async () => {
        a = await login(" " + admin.toUpperCase() + " ", initial);
        const [before] = await db.select().from(sessions);
        const [user] = await db.select().from(users);
        assert.ok(user.lastLoginAt);
        assert.equal((await call("session", 200, a)).json.data.permissions.length, 13);
        assert.deepEqual((await db.select().from(sessions))[0], before);
        assert.deepEqual((await db.select().from(users))[0].lastLoginAt, user.lastLoginAt);
        await status("", "UNAUTHENTICATED");
        await status(a + "x", "UNAUTHENTICATED");
        const created = await create(a);
        temp = created.temporaryPassword;
        id = created.userId;
      });
      await check("401 uniforme y límite exacto de cuenta y global", async () => {
        const fail = async (email = other, value = temp) =>
          (await call("sign-in", 401, "", { email, password: value })).json;
        const expected = await fail(missing);
        assert.equal(expected.code, "UNAUTHORIZED");
        assert.deepEqual(await fail(other, "x"), expected);
        await edit({ isActive: false });
        assert.deepEqual(await fail(), expected);
        await edit({ isActive: true, temporaryPasswordExpiresAt: null });
        assert.deepEqual(await fail(), expected);
        await edit({ temporaryPasswordExpiresAt: new Date(0) });
        assert.deepEqual(await fail(), expected);
        assert.deepEqual(await fail(), expected);
        await call("sign-in", 429, "", { email: other, password: temp });
        assert.equal((await db.select().from(rateLimits).where(account))[0].count, 5);
        await db.delete(rateLimits).where(account);
        await setCount("sign-in", 100);
        await call("sign-in", 429, "", "{");
        await setCount("sign-in", 1);
        await edit({ temporaryPasswordExpiresAt: new Date(Date.now() + 120000) });
      });
      const change = (cookie: string, currentPassword: string, newPassword: string, code: number) =>
        call("change-password", code, cookie, { currentPassword, newPassword });
      await check("Sesiones restringidas, denegación, vigencia y cuotas compartidas", async () => {
        b = await login(other, temp);
        c = await login(other, temp);
        await status(b, "PASSWORD_CHANGE_REQUIRED");
        await edit({ isActive: false });
        await status(b, "DENIED");
        await change(b, temp, next, 403);
        await edit({ isActive: true, temporaryPasswordExpiresAt: new Date(0) });
        await change(b, temp, next, 403);
        await edit({ temporaryPasswordExpiresAt: new Date(Date.now() + 120000) });
        await change(b, temp, "😀".repeat(14), 400);
        await change(b, temp, temp, 400);
        for (let i = 0; i < 4; i++) await change(b, "x", next, 400);
        await change(c, temp, next, 429);
        await db.delete(rateLimits).where(eq(rateLimits.key, counterKey(env, "change-password", "user", id)));
      });
      await check("Cambio obligatorio, auditoría, revocación y cookies", async () => {
        const count = await db.$count(auditLogs);
        const result = await change(c, temp, next, 200);
        assert.ok(result.cookies.length && result.cookies.every(s => /Max-Age=0/i.test(s)));
        assert.equal(await db.$count(auditLogs), count + 1);
        assert.equal(await db.$count(sessions, eq(sessions.userId, id)), 0);
        await status(b, "UNAUTHENTICATED");
        await change(c, temp, next, 401);
        b = await login(other, next);
      });
      await check("Perfil mínimo y permisos actuales de roles activos", async () => {
        const read = async () => (await call("session", 200, b)).json.data;
        await db.insert(permissions).values({ code: obsolete, module: "test", name: "TEST", description: "TEST" });
        await db.insert(rolePermissions).values({ roleId: roleIds[0], permissionCode: obsolete });
        assert.deepEqual(await read(), { status: "AUTHENTICATED", user: { ...profile, id, email: other },
          permissions: codes.slice(0, 2).sort() });
        await db.update(roles).set({ isActive: false }).where(eq(roles.id, roleIds[1]));
        assert.deepEqual((await read()).permissions, [codes[0]]);
        await setCount("session", 600);
        await call("session", 429, b);
        await setCount("session", 0);
      });
      await check("Cambio voluntario y nueva autenticación", async () => {
        await change(b, next, next.normalize("NFKC"), 400);
        await change(b, next, initial, 200);
        await status(b, "UNAUTHENTICATED");
        await db.delete(rateLimits).where(account);
        b = await login(other, initial);
        c = await login(other, initial);
      });
      await check("Fallo persistente real de borrado y 503 sin excepción", async () => {
        const lock = await pool.connect();
        try {
          await lock.query("begin");
          await lock.query("select id from sessions for update");
          await call("sign-out", 500, b);
          assert.equal(await db.$count(sessions), 3);
          await lock.query("lock table rate_limits in access exclusive mode");
          await call("sign-out", 503, b);
          await call("session", 503, a);
        } finally {
          await lock.query("rollback");
          lock.release();
        }
      });
      await check("Cierre idempotente, inactivo, vencido y restringido sin afectar otras sesiones", async () => {
        await edit({ isActive: false });
        await call("sign-out", 200, b);
        await call("sign-out", 200, b);
        await call("sign-out", 200);
        assert.equal(await db.$count(sessions), 2);
        await db.update(sessions).set({ expiresAt: new Date(0) }).where(eq(sessions.userId, id));
        await call("sign-out", 200, c);
        assert.equal(await db.$count(sessions), 1);
        await edit({ isActive: true, mustChangePassword: true, temporaryPasswordExpiresAt: new Date(Date.now() + 60000) });
        await call("sign-out", 200, await login(other, initial));
        assert.equal(await db.$count(sessions), 1);
      });
      await check("Reserva ante vencimiento, bloqueo y confirmación fallida", async () => {
        await db.delete(rateLimits).where(account);
        const expired = await login(other, initial);
        await db.update(sessions).set({ expiresAt: new Date(0) }).where(eq(sessions.userId, id));
        await setCount("sign-out", 120);
        await call("sign-out", 429, expired);
        const lock = await pool.connect();
        try {
          await lock.query("begin");
          await lock.query("select id from sessions where user_id=$1 for update", [adminId]);
          await call("sign-out", 503, a);
        } finally {
          await lock.query("rollback");
          lock.release();
        }
        const reserve = eq(rateLimits.key, counterKey(env, "sign-out", "reserve"));
        assert.equal((await db.select().from(rateLimits).where(reserve))[0].count, 2);
        assert.equal(await db.$count(sessions), 2);
        await status(expired, "UNAUTHENTICATED");
        await db.update(rateLimits).set({ lastRequest: 0 })
          .where(sql`${rateLimits.key} like 'ggt:v1:sign-out:session:%' or ${reserve}`);
        assert.equal((await cleanExpiredAuthLimits(db)).deleted, 3);
      });
      await check("Reserva excepcional, firma, ambigüedad, repetición y concurrencia", async () => {
        b = await login(other, initial);
        await setCount("sign-out", 120);
        const count = await db.$count(rateLimits);
        for (const cookie of ["", b + "x", b + "; " + b, b.split("=")[0] + "=%FF"]) {
          await call("sign-out", 429, cookie);
        }
        assert.equal(await db.$count(rateLimits), count);
        await call("sign-out", 200, b);
        const results = await Promise.all(Array.from({ length: 5 }, () =>
          routes["sign-out"](new Request(origin, { method: "POST", headers: { origin, cookie: a } }))));
        assert.deepEqual(results.map(r => r.status).sort(), [200, 429, 429, 429, 429]);
        assert.equal(await db.$count(sessions), 0);
        const records = await db.select().from(rateLimits).where(sql`${rateLimits.key} like 'ggt:v1:sign-out:session:%'`);
        assert.deepEqual(records.map(r => r.count).sort(), [1, 3]);
        const reserve = eq(rateLimits.key, counterKey(env, "sign-out", "reserve"));
        await db.update(rateLimits).set({ count: 29 }).where(reserve);
        await call("sign-out", 429, decodeURIComponent(b));
        await call("sign-out", 429, c);
        assert.equal(await db.$count(rateLimits), count + 3);
        assert.equal((await db.select().from(rateLimits).where(reserve))[0].count, 30);
        await db.update(rateLimits).set({ lastRequest: 0 }).where(inArray(rateLimits.key, records.map(r => r.key)));
        assert.equal((await cleanExpiredAuthLimits(db)).deleted, 2);
      });
    });
  } catch {
    throw new Error("Fallo protegido en " + stage);
  } finally {
    await pool.end();
  }
});
