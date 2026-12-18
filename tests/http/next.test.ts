import { prepare } from "./setup";
import { fork } from "node:child_process";
import { once } from "node:events";
import { request } from "node:https";
import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { fixture, password } from "./fixture";
import { rateLimits, sessions, users } from "../../src/server/db/schema";
import { counterKey } from "../../src/server/auth/rate-limit";

test("Next compilado en HTTPS local con TEST", { timeout: 90000 }, async t => {
  const child = fork("tests/http/server.ts", [], {
    silent: true, execArgv: ["--import", "tsx"],
    env: { ...process.env, NODE_TEST_CONTEXT: undefined, NODE_ENV: "production", BETTER_AUTH_SECRETS: "", NEXT_TELEMETRY_DISABLED: "1" },
  });
  child.stdout?.resume();
  child.stderr?.resume();
  const exit = once(child, "exit");
  let stage = "inicio";
  try {
    let message;
    do {
      [message] = await Promise.race([
      once(child, "message", { signal: AbortSignal.timeout(30000) }),
      exit.then(() => { throw new Error(); }),
    ]);
    } while (!message?.origin);
    const { origin, cert } = message;
    assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/);
    const { pool, env } = await prepare(origin);
    try {
      await fixture(pool, env, async ({ db, admin, initial, adminId, other, create, reset, register }) => {
        const check = async (label: string, run: () => Promise<void>) => {
          stage = label;
          let ok = false;
          await t.test(label, async () => {
            try { await run(); ok = true; } catch (error) {
              const trace = error instanceof Error ? error.stack?.split("\n").find(line => line.includes("next.test.ts:")) : "";
              throw new Error("Fallo HTTPS " + trace?.match(/next.test.ts:\d+/)?.[0] + " " + last);
            }
          });
          assert.ok(ok);
        };
        let last = "";
        async function send(path: string, method: string, cookie = "", body?: object, site = origin, crossSite = false) {
          last = path + " " + method;
          const result = await new Promise<{ status: number; headers: import("node:http").IncomingHttpHeaders; text: string }>((resolve, reject) => {
            const req = request(origin + (path === "/home" ? path : "/api/auth/" + path), {
              ca: cert, method, agent: false, headers: { cookie, ...(site ? { origin: site } : {}),
                ...(crossSite ? { "sec-fetch-site": "cross-site" } : {}),
                ...(body ? { "content-type": "application/json" } : {}) },
            }, res => {
              let text = "";
              res.setEncoding("utf8");
              res.on("data", part => { text += part; });
              res.on("end", () => resolve({ status: res.statusCode!, headers: res.headers, text }));
              res.on("error", reject);
            });
            req.on("error", reject);
            req.setTimeout(12000, () => req.destroy());
            req.end(JSON.stringify(body));
          });
          last += " " + result.status;
          assert.ok(!result.headers["access-control-allow-origin"]);
          if (path === "/home") assert.match(result.headers["cache-control"] ?? "", /no-store/);
          else if (![404, 405, 204].includes(result.status)) assert.equal(result.headers["cache-control"], "no-store");
          return result;
        }
        async function verifyHome(cookie: string, allowed: boolean) {
          const page = await send("/home", "GET", cookie, undefined, "");
          if (allowed) {
            assert.equal(page.status, 200);
            assert.ok(page.text.includes("Ana Díaz") && page.text.includes('aria-current="page"'));
            assert.ok(!page.text.includes(admin));
          } else {
            // Con streaming, Next puede comunicar la redirección dentro del documento.
            assert.ok(page.headers.location === "/login" || page.text.includes("/login"));
            assert.ok(!page.text.includes("Ana Díaz") && !page.text.includes("Espacio de trabajo"));
          }
        }
        async function login(email: string, value: string) {
          const res = await send("sign-in", "POST", "", { email, password: value });
          assert.equal(res.status, 200);
          assert.deepEqual(JSON.parse(res.text), { ok: true, data: { authenticated: true } });
          const values = res.headers["set-cookie"]!;
          assert.equal(values.length, 1);
          const item = values[0];
          for (const rule of [/^__Secure-better-auth\.session_token=/, /HttpOnly/i, /Secure;/i,
            /SameSite=Lax/i, /Path=\//i, /Max-Age=86400/i]) assert.ok(rule.test(item + ";"));
          assert.ok(!/Domain=/i.test(item));
          return item.split(";")[0];
        }
        async function state(cookie: string, status: string, size = 0) {
          const res = await send("session", "GET", cookie, undefined, "");
          assert.equal(res.status, 200);
          const data = JSON.parse(res.text).data;
          if (size) {
            assert.equal(data.status, status);
            assert.equal(data.permissions.length, size);
          } else assert.deepEqual(data, { status });
        }
        function cleared(values: string[] | undefined) {
          assert.ok(values && values.length >= 2 && values.every(v => /Max-Age=0/i.test(v)));
        }
        async function change(cookie: string, currentPassword: string, newPassword: string, id: string) {
          const res = await send("change-password", "POST", cookie, { currentPassword, newPassword });
          assert.equal(res.status, 200);
          assert.deepEqual(JSON.parse(res.text), { ok: true, data: { reauthenticationRequired: true } });
          cleared(res.headers["set-cookie"]);
          assert.equal(await db.$count(sessions, eq(sessions.userId, id)), 0);
          await state(cookie, "UNAUTHENTICATED");
        }
        let a = "", b = "", id = "";
        const passwordForAdmin = password(), first = password(), second = password(), third = password();
        await check("Métodos, rutas ausentes, origen, CORS y ausencia de caché", async () => {
          await state("", "UNAUTHENTICATED");
          assert.equal(await db.$count(rateLimits, eq(rateLimits.key, counterKey(env, "session", "global"))), 1);
          assert.equal((await send("session", "POST")).status, 405);
          for (const path of ["sign-in", "change-password", "sign-out"]) {
            assert.equal((await send(path, "GET")).status, 405);
            assert.equal((await send(path, "POST", "", undefined, "https://example.invalid")).status, 403);
          }
          assert.equal((await send("sign-out", "POST", "", { sessionId: "otra" })).status, 400);
          assert.equal((await send("sign-in", "OPTIONS")).status, 204);
          assert.equal((await send("sign-up/email", "POST")).status, 404);
          assert.equal((await send("session", "HEAD")).status, 200);
        });
        await check("Administrador definitivo y escenario restringido sintético de TEST", async () => {
          a = await login(admin, initial);
          await state(a, "AUTHENTICATED", 13);
          await verifyHome(a, true);
          await verifyHome("", false);
          await db.update(users).set({ mustChangePassword: true, temporaryPasswordExpiresAt: new Date(Date.now() + 60000) })
            .where(eq(users.id, adminId));
          await state(a, "PASSWORD_CHANGE_REQUIRED");
          await verifyHome(a, false);
          await change(a, initial, passwordForAdmin, adminId);
          a = await login(admin, passwordForAdmin);
          await state(a, "AUTHENTICATED", 13);
        });
        await check("Alta privada, cambio obligatorio, perfil y cambio voluntario", async () => {
          const created = await create(a);
          id = created.userId;
          b = await login(other, created.temporaryPassword);
          await state(b, "PASSWORD_CHANGE_REQUIRED");
          await change(b, created.temporaryPassword, first, id);
          b = await login(other, first);
          await state(b, "AUTHENTICATED", 2);
          await change(b, first, second, id);
          b = await login(other, second);
          await state(b, "AUTHENTICATED", 2);
        });
        await check("Cierre real, expiraciones independientes y rechazo posterior", async () => {
          const res = await send("sign-out", "POST", b);
          assert.equal(res.status, 200);
          assert.deepEqual(JSON.parse(res.text), { ok: true, data: { authenticated: false } });
          cleared(res.headers["set-cookie"]);
          assert.equal(await db.$count(sessions, eq(sessions.userId, id)), 0);
          await state(b, "UNAUTHENTICATED");
        });
        await check("Recuperación asistida y nueva autenticación", async () => {
          const recovered = await reset(a, id);
          b = await login(other, recovered.temporaryPassword);
          await state(b, "PASSWORD_CHANGE_REQUIRED");
          await change(b, recovered.temporaryPassword, third, id);
          b = await login(other, third);
          await state(b, "AUTHENTICATED", 2);
          const res = await send("sign-in", "POST", "", { email: other, password: third });
          assert.equal(res.status, 429);
          assert.ok(Number(res.headers["retry-after"]) > 0);
          assert.equal(JSON.parse(res.text).code, "RATE_LIMIT_EXCEEDED");
          assert.equal(await db.$count(rateLimits, eq(rateLimits.key, counterKey(env, "sign-in", "account", other))), 1);
        });
        await check("Revocación excepcional real y rechazo de repetición", async () => {
          await register(b);
          await db.update(rateLimits).set({ count: 120, lastRequest: Date.now() + 60000 })
            .where(eq(rateLimits.key, counterKey(env, "sign-out", "global")));
          assert.equal((await send("sign-out", "POST", b + "; " + b)).status, 429);
          const res = await send("sign-out", "POST", b);
          assert.equal(res.status, 200);
          cleared(res.headers["set-cookie"]);
          assert.equal((await send("sign-out", "POST", b)).status, 429);
          assert.equal(await db.$count(sessions, eq(sessions.userId, id)), 0);
          await state(a, "AUTHENTICATED", 13);
        });
        await check("HEAD comparte protección, cuota y vigencia de GET sin divulgar datos", async () => {
          const global = eq(rateLimits.key, counterKey(env, "session", "global"));
          const count = async () => (await db.select().from(rateLimits).where(global))[0].count;
          const current = () => db.select().from(sessions).where(eq(sessions.userId, adminId));
          const before = await current();
          assert.equal(before.length, 1);
          const head = async (status: number, crossSite = false) => {
            const res = await send("session", "HEAD", a, undefined, "", crossSite);
            assert.equal(res.status, status);
            assert.equal(res.text, "");
            assert.equal(res.headers["cache-control"], "no-store");
            assert.ok(!res.headers["set-cookie"] && !res.headers.location);
            const headers = JSON.stringify(res.headers);
            for (const value of [admin, adminId, before[0].id, before[0].token, a]) {
              assert.ok(!headers.includes(value));
            }
            if (status === 429) assert.ok(Number(res.headers["retry-after"]) > 0);
          };
          // Último escenario. La limpieza dirigida elimina el contador al finalizar.
          await db.update(rateLimits).set({ count: 599, lastRequest: Date.now() + 60000 }).where(global);
          await head(403, true);
          assert.equal(await count(), 599);
          await head(200);
          assert.equal(await count(), 600);
          assert.equal((await send("session", "GET", a)).status, 429);
          await head(429);
          assert.equal(await count(), 600);
          assert.deepEqual(await current(), before);
        });
      });
    } finally {
      await pool.end();
    }
  } catch {
    throw new Error("Fallo de Next en " + stage);
  } finally {
    if (child.connected) child.send("stop");
    const timer = setTimeout(() => child.kill(), 5000);
    const [code] = await exit;
    clearTimeout(timer);
    if (code !== 0) throw new Error("Next terminó en " + stage + " con código " + code);
  }
});
