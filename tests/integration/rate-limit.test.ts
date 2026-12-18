import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { APIError } from "better-auth/api";
import { eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { getTestAuthEnvironment, withTestDatabase } from "../../scripts/lib/test-db";
import { createAuthInstances } from "../../src/server/auth/auth.config";
import {
  authLimits, cleanExpiredAuthLimits, counterKey, createAuthLimiter, RateLimitError,
} from "../../src/server/auth/rate-limit";
import type { SessionDb } from "../../src/server/auth/session";
import * as schema from "../../src/server/db/schema";
import { AppError } from "../../src/server/errors/app-error";
import { getBetterAuthUrl } from "../../src/server/env";

const { rateLimits } = schema;
const env = getTestAuthEnvironment();
const address = () => randomUUID() + "@example.invalid";
const blocked = (error: unknown) => error instanceof RateLimitError && error.retryAfter > 0;
const offline = (error: unknown) => error instanceof AppError && error.statusCode === 503 &&
  error.code === "SERVICE_UNAVAILABLE" && !error.cause && !error.message.includes("SQL");

async function waitFor(db: SessionDb, waiter: number, holder: number) {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const result = await db.execute(sql`select ${holder}::int = any(pg_blocking_pids(${waiter}::int)) as waiting`);
    if (result.rows[0].waiting) return;
    await delay(15);
  }
  throw new Error("No se observó el bloqueo.");
}

test("limitación HTTP persistente en TEST", { timeout: 120000 }, t =>
  withTestDatabase(first => withTestDatabase(second => withTestDatabase(async third => {
    const a = drizzle(first, { schema });
    const b = drizzle(second, { schema });
    const c = drizzle(third, { schema });
    const [one, two] = await Promise.all([first, second, third].map(async client => {
      await client.query("set statement_timeout = '15s'");
      return (await client.query("select pg_backend_pid() as pid")).rows[0].pid as number;
    }));
    const owned = new Set<string>();
    function key(...args: Parameters<typeof counterKey> extends [unknown, ...infer Tail] ? Tail : never) {
      const k = counterKey(env, ...args);
      owned.add(k);
      return k;
    }
    const globalSignIn = key("sign-in", "global");
    const globalSession = key("session", "global");
    const globalSignOut = key("sign-out", "global");
    key("change-password", "global");
    const read = async (k: string) => (await c.select().from(rateLimits).where(eq(rateLimits.key, k)))[0];
    const now = async () => Number((await c.execute(sql`
      select floor(extract(epoch from clock_timestamp()) * 1000)::bigint as ms`)).rows[0].ms);
    const signIn = (db: SessionDb, email: string, ip?: string) =>
      createAuthLimiter(db, env, "sign-in", ip).forIdentity({ email });
    async function check(label: string, run: () => Promise<void>) {
      await t.test(label, async () => {
        try { await run(); } catch { throw new Error("Falló la comprobación de " + label); }
      });
    }
    async function batch(tasks: Promise<void>[], allowed: number) {
      const results = await Promise.allSettled(tasks);
      assert.equal(results.filter(r => r.status === "fulfilled").length, allowed);
      assert.ok(results.every(r => r.status === "fulfilled" || blocked(r.reason)));
    }

    assert.equal(await c.$count(rateLimits), 0);
    try {
      await check("auth.api sin contador nativo y manejador HTTP con rechazo contabilizado", async () => {
        const { auth } = createAuthInstances(a, env);
        const origin = getBetterAuthUrl(env);
        const body = { email: address(), password: randomUUID() };
        const headers = { origin: "https://invalid.example", cookie: "test=1", "content-type": "application/json" };
        await assert.rejects(auth.api.signInEmail({ body, headers: new Headers(headers) }),
          (e: unknown) => e instanceof APIError && e.body?.code === "OPERATION_NOT_ALLOWED");
        assert.equal(await c.$count(rateLimits), 0);
        const native = () => auth.handler(new Request(origin + "/api/auth/sign-in/email", {
          method: "POST", headers, body: JSON.stringify(body),
        }));
        const response = await native();
        const [row] = await c.select().from(rateLimits);
        if (row) owned.add(row.key);
        assert.equal(response.status, 403);
        assert.ok(row.key.includes("|") && !row.key.startsWith("ggt:") && row.count === 1);
        await native();
        await native();
        assert.equal((await native()).status, 429);
        assert.equal((await read(row.key)).count, 3);
        await createAuthLimiter(b, env, "session").beforeRequest();
        const ours = await read(globalSession);
        // Renovar el contador nativo provoca su poda global por last_request.
        await c.update(rateLimits).set({ lastRequest: 0 }).where(eq(rateLimits.key, row.key));
        await native();
        assert.equal((await read(row.key)).count, 1);
        assert.deepEqual(await read(globalSession), ours);
      });

      await check("etapas únicas, correo normalizado, cuenta inexistente y dimensiones separadas", async () => {
        const email = address();
        const account = key("sign-in", "account", email);
        const ip = key("sign-in", "ip", "192.0.2.1");
        const limiter = createAuthLimiter(a, env, "sign-in", "::ffff:192.0.2.1");
        await Promise.all([limiter.beforeRequest(), limiter.beforeRequest()]);
        assert.equal(await read(account), undefined);
        await Promise.all([limiter.forIdentity({ email }), limiter.forIdentity({ email: " " + email.toUpperCase() })]);
        for (const k of [globalSignIn, account, ip]) assert.equal((await read(k)).count, 1);
        const initial = await read(account);
        for (let i = 1; i < authLimits["sign-in"].account; i++) await signIn(b, email);
        for (let i = 0; i < 2; i++) await assert.rejects(signIn(a, email), blocked);
        assert.equal((await read(account)).count, 5);
        assert.equal((await read(account)).lastRequest, initial.lastRequest);
        assert.equal((await read(globalSignIn)).count, 7);
        const another = address();
        const different = key("sign-in", "account", another);
        await signIn(b, another);
        assert.equal((await read(different)).count, 1);
        await c.update(rateLimits).set({ lastRequest: await now() }).where(eq(rateLimits.key, account));
        await signIn(b, email);
        const renewed = await read(account);
        assert.equal(renewed.count, 1);
        assert.ok(renewed.lastRequest > initial.lastRequest);
      });

      await check("IP ausente y encabezados falsos no crean dimensiones", async () => {
        const headers = new Headers({ "x-real-ip": "192.0.2.4", "x-forwarded-for": "192.0.2.5",
          forwarded: "for=192.0.2.6" });
        const { auth } = createAuthInstances(b, env);
        await createAuthLimiter(b, env, "sign-out").beforeRequest();
        await auth.api.getSession({ headers });
        const rows = await c.select().from(rateLimits);
        assert.equal(rows.filter(r => r.key.startsWith("ggt:v1:sign-out:")).length, 1);
        assert.equal((await read(globalSignOut)).count, 1);
        assert.equal((await read(globalSession)).count, 1);
      });

      await check("usuario de sesión ordinaria y restringida comparte presupuesto", async () => {
        const userId = randomUUID();
        const user = key("change-password", "user", userId);
        for (let i = 0; i < 5; i++) {
          await createAuthLimiter(a, env, "change-password").forIdentity({ access: {
            status: i % 2 ? "AUTHENTICATED" : "PASSWORD_CHANGE_REQUIRED", userId, sessionId: randomUUID(),
          } });
        }
        await assert.rejects(createAuthLimiter(a, env, "change-password").forIdentity({ access: {
          status: "AUTHENTICATED", userId, sessionId: randomUUID(),
        } }), blocked);
        assert.equal((await read(user)).count, 5);
        await assert.rejects(createAuthLimiter(a, env, "change-password").forIdentity({
          access: { status: "DENIED" },
        }), { statusCode: 403 });
      });

      await check("persistencia tras autenticación real fallida y ROLLBACK empresarial", async () => {
        const email = address();
        const account = key("sign-in", "account", email);
        await signIn(a, email);
        await assert.rejects(createAuthInstances(b, env).signIn({ email, password: randomUUID() }),
          (e: unknown) => e instanceof APIError && e.body?.code === "INVALID_EMAIL_OR_PASSWORD");
        assert.equal((await read(account)).count, 1);
        const rollback = new Error("rollback");
        await assert.rejects(b.transaction(async tx => {
          await assert.rejects(createAuthLimiter(tx, env, "session").beforeRequest(), TypeError);
          await signIn(a, email);
          throw rollback;
        }), e => e === rollback);
        assert.equal((await read(account)).count, 2);
      });

      await check("fallo real de PostgreSQL se traduce a 503 y libera la conexión", async () => {
        await first.query("set search_path = pg_catalog");
        try {
          await assert.rejects(createAuthLimiter(a, env, "session").beforeRequest(), offline);
        } finally {
          await first.query("set search_path = public");
        }
        await createAuthLimiter(a, env, "session").beforeRequest();
      });

      await check("primera inserción, incremento concurrente y corte exacto de cuenta", async () => {
        const email = address();
        const account = key("sign-in", "account", email);
        const workers = [a, b, c];
        for (const allowed of [3, 2, 0]) {
          const requests = workers.map(db => createAuthLimiter(db, env, "sign-in"));
          await Promise.all(requests.map(r => r.beforeRequest()));
          await batch(requests.map(r => r.forIdentity({ email })), allowed);
        }
        assert.equal((await read(account)).count, 5);
      });

      await check("dimensiones simultáneas, máximo por IP y global sin crecimiento al saturar", async () => {
        const ip = "2001:db8::1";
        const ipKey = key("sign-out", "ip", ip);
        const hit = (db: SessionDb) => createAuthLimiter(db, env, "sign-out", ip).beforeRequest();
        const workers = [a, b, c];
        await batch(workers.map(hit), 3);
        await c.update(rateLimits).set({ count: 29 }).where(eq(rateLimits.key, ipKey));
        await batch(workers.map(hit), 1);
        assert.equal((await read(ipKey)).count, 30);
        assert.equal((await read(globalSignOut)).count, 7);
        const time = await now();
        await c.update(rateLimits).set({ count: 119, lastRequest: time + 15000 }).where(eq(rateLimits.key, globalSignOut));
        await c.update(rateLimits).set({ lastRequest: time + 59000 }).where(eq(rateLimits.key, ipKey));
        await batch(workers.map(db => createAuthLimiter(db, env, "sign-out").beforeRequest()), 1);
        await assert.rejects(hit(a), (e: unknown) => e instanceof RateLimitError && e.retryAfter > 45 && e.retryAfter <= 59);
        assert.equal((await read(globalSignOut)).count, 120);
        const fresh = key("sign-out", "ip", "192.0.2.122");
        await assert.rejects(createAuthLimiter(a, env, "sign-out", "192.0.2.122").beforeRequest(), blocked);
        assert.equal(await read(fresh), undefined);
      });

      await check("reloj tras la espera, renovación concurrente y otra operación independiente", async () => {
        const email = address();
        const account = key("sign-in", "account", email);
        await signIn(b, email);
        const until = await now() + 1500;
        await c.update(rateLimits).set({ count: 5, lastRequest: until }).where(eq(rateLimits.key, account));
        let waiting: Promise<void> | undefined;
        try {
          await b.transaction(async tx => {
            await tx.select().from(rateLimits).where(eq(rateLimits.key, account)).for("update");
            waiting = signIn(a, email);
            void waiting.catch(() => {});
            await waitFor(c, one, two);
            await createAuthLimiter(c, env, "session").beforeRequest();
            const another = address();
            key("sign-in", "account", another);
            await signIn(c, another);
            await delay(Math.max(0, until - await now() + 5));
          });
        } finally {
          await waiting;
        }
        const renewed = await read(account);
        assert.equal(renewed.count, 1);
        assert.ok(renewed.lastRequest >= until + 300000);
        await c.update(rateLimits).set({ lastRequest: 0 }).where(eq(rateLimits.key, account));
        await batch([a, b, c].map(db => signIn(db, email)), 3);
        assert.equal((await read(account)).count, 3);
      });

      await check("limpieza acotada conserva filas nativas, vigentes y renovaciones concurrentes", async () => {
        const keep = key("sign-in", "account", address());
        const native = "no-trusted-ip|/test-" + randomUUID();
        owned.add(native);
        const stale = Array.from({ length: 103 }, () => key("sign-in", "account", address()));
        await c.insert(rateLimits).values([...stale, keep, native].map(k => ({ key: k, count: 1, lastRequest: 0 })));
        const deadline = await now() + 300000;
        await b.transaction(async tx => {
          await tx.update(rateLimits).set({ lastRequest: deadline }).where(eq(rateLimits.key, keep));
          const page = await cleanExpiredAuthLimits(a);
          assert.ok(page.deleted <= 100 && page.cursor);
          assert.ok(await c.$count(rateLimits, inArray(rateLimits.key, stale)) >= 3);
          await cleanExpiredAuthLimits(a, page.cursor);
        });
        await cleanExpiredAuthLimits(a);
        assert.equal(await c.$count(rateLimits, inArray(rateLimits.key, stale)), 0);
        assert.equal((await read(keep)).lastRequest, deadline);
        assert.equal((await read(native)).lastRequest, 0);
        assert.ok((await read(globalSignIn)).count > 0);
      });
    } finally {
      await c.delete(rateLimits).where(inArray(rateLimits.key, [...owned]));
      assert.equal(await c.$count(rateLimits), 0);
    }
  }))));
