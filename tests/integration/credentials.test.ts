import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { APIError } from "better-auth/api";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { getTestAuthEnvironment, withTestDatabase } from "../../scripts/lib/test-db";
import { createAuthInstances, provisionUser } from "../../src/server/auth/auth.config";
import { changeCredential, matchesCredential, replaceCredential } from "../../src/server/auth/credentials";
import { getSessionAccess, type SessionDb } from "../../src/server/auth/session";
import { revokeUserSessions } from "../../src/server/auth/session.service";
import type { AdministrationTransaction as Tx } from "../../src/server/db/administration-lock";
import * as schema from "../../src/server/db/schema";
import { AppError } from "../../src/server/errors/app-error";

const env = getTestAuthEnvironment();
const { users, accounts, sessions } = schema;
const invalid = (e: unknown) => e instanceof AppError && e.code === "VALIDATION_ERROR";
const rejected = (e: unknown) => e instanceof APIError && e.body?.code === "INVALID_EMAIL_OR_PASSWORD";

async function empty(db: SessionDb) {
  for (const table of Object.values(schema)) assert.equal(await db.$count(table), 0);
}

async function waitFor(db: SessionDb, waiter: number, holder: number) {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const result = await db.execute(sql`select ${holder}::int = any(pg_blocking_pids(${waiter}::int)) as waiting`);
    if (result.rows[0].waiting) return;
    await delay(15);
  }
  throw new Error("No se observó la espera de PostgreSQL.");
}

test("credenciales transaccionales en TEST", { timeout: 120000 }, t =>
  withTestDatabase(first => withTestDatabase(second => withTestDatabase(async third => {
    const a = drizzle(first, { schema });
    const b = drizzle(second, { schema });
    const c = drizzle(third, { schema });
    const [one, two, three] = await Promise.all([first, second, third].map(async client => {
      await client.query("set statement_timeout = '15s'");
      return (await client.query("select pg_backend_pid() as pid")).rows[0].pid as number;
    }));
    const email = randomUUID() + "@example.invalid";
    const other = randomUUID() + "@example.invalid";
    const initial = " Ａ!" + randomUUID() + " ";
    const next = " 😀!" + randomUUID() + " ";
    const final = randomUUID();
    const login = (db: SessionDb, password: string, address = email) =>
      createAuthInstances(db, env).signIn({ email: address, password });
    const access = (headers: Headers) => getSessionAccess(c, createAuthInstances(c, env).auth,
      new Headers({ cookie: headers.getSetCookie().map(v => v.split(";")[0]).join("; ") }));
    const rollback = new Error("Reversión de fixture");
    await empty(c);
    try {
      const [id] = await a.transaction(async tx => {
        const ids: string[] = [];
        for (const address of [email, other]) {
          const row = await provisionUser(tx, {
            email: address, firstName: "Ana", lastName: "Test",
          }, initial, env);
          ids.push(row.id);
        }
        await tx.update(users).set({ isActive: true, mustChangePassword: false }).where(inArray(users.id, ids));
        return ids;
      });
      const owns = eq(accounts.userId, id);
      const subject = eq(users.id, id);
      async function stored(db: SessionDb, password: string) {
        const [row] = await db.select().from(accounts).where(owns);
        return !!row.password && await verifyPassword({ hash: row.password, password });
      }
      async function scenario(label: string, run: () => Promise<void>) {
        await t.test(label, async () => {
          try { await run(); } catch { throw new Error("Falló la comprobación de " + label); }
        });
      }

      await scenario("rechazo de conexión raíz, identidad ausente y cuentas inconsistentes", async () => {
        const root = a as unknown as Tx;
        await assert.rejects(changeCredential(root, id, initial, next), TypeError);
        await assert.rejects(replaceCredential(root, id, next), TypeError);
        await assert.rejects(a.transaction(tx => replaceCredential(tx, randomUUID(), next)), /integridad/);
        const [account] = await a.select().from(accounts).where(owns);
        for (const corrupt of [
          (tx: Tx) => tx.delete(accounts).where(owns),
          (tx: Tx) => tx.update(accounts).set({ accountId: randomUUID() }).where(owns),
          (tx: Tx) => tx.update(accounts).set({ providerId: "other" }).where(owns),
          (tx: Tx) => tx.update(accounts).set({ password: null }).where(owns),
          (tx: Tx) => tx.update(accounts).set({ password: "invalid:hash" }).where(owns),
          (tx: Tx) => tx.insert(accounts).values({ ...account, id: randomUUID() }),
        ]) {
          await assert.rejects(a.transaction(async tx => {
            await corrupt(tx);
            await replaceCredential(tx, id, next);
          }), /integridad/);
        }
        assert.ok(await stored(c, initial));
      });

      await scenario("verificación, equivalencia NFKC y errores sin secretos", async () => {
        await a.transaction(async tx => {
          const equivalent = initial.replace("Ａ", "A");
          assert.ok(await matchesCredential(tx, id, initial));
          assert.ok(await matchesCredential(tx, id, equivalent));
          assert.ok(!await matchesCredential(tx, id, initial.trim()));
          assert.ok(!await matchesCredential(tx, id, "x".repeat(257)));
          const [account] = await tx.select().from(accounts).where(owns);
          for (const operation of [
            changeCredential.bind(null, tx, id, next, initial),
            changeCredential.bind(null, tx, id, initial, initial),
            changeCredential.bind(null, tx, id, initial, equivalent),
            replaceCredential.bind(null, tx, id, equivalent),
          ]) {
            await assert.rejects(operation(), (e: unknown) => {
              const text = String(e) + JSON.stringify(e);
              return invalid(e) && ![initial, next, equivalent, account.password!].some(v => text.includes(v));
            });
          }
          await assert.rejects(changeCredential(tx, id, next, final), invalid);
          assert.ok(await stored(tx, initial));
        });
      });

      await scenario("límites ASCII y suplementarios, clave anterior corta y ROLLBACK", async () => {
        await assert.rejects(a.transaction(async tx => {
          const short = "x";
          await tx.update(accounts).set({ password: await hashPassword(short) }).where(owns);
          assert.ok(await matchesCredential(tx, id, short));
          let current = short;
          for (const char of ["a", "😀"]) {
            for (const n of [14, 15, 128, 129]) {
              const candidate = char.repeat(n);
              const operation = changeCredential(tx, id, current, candidate);
              if (n === 14 || n === 129) await assert.rejects(operation, invalid);
              else {
                assert.ok(await operation === undefined);
                assert.ok(await matchesCredential(tx, id, candidate));
                current = candidate;
              }
            }
          }
          throw rollback;
        }), e => e === rollback);
        assert.ok(await stored(c, initial));
      });

      await scenario("fallo SQL posterior revierte estado, credencial y revocación", async () => {
        const h = await login(a, initial);
        let reached = false;
        await assert.rejects(a.transaction(async tx => {
          await replaceCredential(tx, id, next);
          await tx.update(users).set({ mustChangePassword: true }).where(subject);
          await revokeUserSessions(tx, id);
          reached = true;
          await tx.execute(sql`select 1/0`);
        }));
        assert.ok(reached && await stored(c, initial));
        assert.equal((await access(h)).status, "AUTHENTICATED");
      });

      await scenario("COMMIT visible desde otra conexión sin efectos empresariales implícitos", async () => {
        const state = async () => JSON.stringify([await c.select().from(users).orderBy(users.id),
          await c.select().from(sessions), await c.select().from(schema.auditLogs),
          await c.select().from(schema.userRoles)]);
        const before = await state();
        await a.transaction(async tx => {
          assert.ok(await changeCredential(tx, id, initial, next) === undefined);
          assert.ok(await stored(tx, next) && await stored(c, initial));
        });
        assert.ok(before === await state() && await stored(c, next));
        await assert.rejects(login(b, initial), rejected);
        await assert.rejects(login(b, next.trim()), rejected);
        assert.equal((await access(await login(b, next))).status, "AUTHENTICATED");
      });

      // Observar el bloqueo antes de liberar la transacción y esperar también los trabajos fallidos.
      await scenario("inicio previo al cambio, sesión emitida y luego revocada", async () => {
        let issued: Promise<Headers> | undefined;
        let changed: Promise<void> | undefined;
        try {
          await c.transaction(async tx => {
            await tx.execute(sql`lock table sessions in share mode`);
            issued = login(a, next);
            void issued.catch(() => {});
            await waitFor(tx, one, three);
            changed = b.transaction(async writer => {
              await changeCredential(writer, id, next, final);
              await revokeUserSessions(writer, id);
            });
            void changed.catch(() => {});
            await waitFor(tx, two, one);
          });
        } finally {
          await Promise.allSettled([issued, changed]);
        }
        await changed;
        assert.equal((await access(await issued!)).status, "UNAUTHENTICATED");
        assert.equal(await c.$count(sessions, eq(sessions.userId, id)), 0);
        await assert.rejects(login(b, next), rejected);
      });

      await scenario("inicio en espera rechaza la clave anterior y otro usuario puede entrar", async () => {
        let waiting: Promise<void> | undefined;
        try {
          await a.transaction(async tx => {
            assert.ok(await replaceCredential(tx, id, initial) === undefined);
            await tx.update(users).set({ mustChangePassword: true,
              temporaryPasswordExpiresAt: new Date(Date.now() + 60000) }).where(subject);
            await revokeUserSessions(tx, id);
            waiting = assert.rejects(login(b, final, email.toUpperCase()), rejected);
            void waiting.catch(() => {});
            await waitFor(c, two, one);
            assert.equal((await access(await login(c, initial, other))).status, "AUTHENTICATED");
          });
        } finally {
          await waiting;
        }
        assert.equal(await c.$count(sessions, eq(sessions.userId, id)), 0);
        await assert.rejects(login(b, final), rejected);
        assert.equal((await access(await login(b, initial))).status, "PASSWORD_CHANGE_REQUIRED");
      });

      await scenario("dos cambios concurrentes revalidan la contraseña bajo bloqueo", async () => {
        let waiting: Promise<void> | undefined;
        try {
          await a.transaction(async tx => {
            await changeCredential(tx, id, initial, next);
            waiting = assert.rejects(b.transaction(writer =>
              changeCredential(writer, id, initial, final)), invalid);
            void waiting.catch(() => {});
            await waitFor(c, two, one);
            await revokeUserSessions(tx, id);
          });
        } finally {
          await waiting;
        }
        assert.ok(await stored(c, next));
      });

      await scenario("revocación concurrente continúa tras ROLLBACK del cambio", async () => {
        const h = await login(a, next);
        let waiting: Promise<void> | undefined;
        try {
          await assert.rejects(a.transaction(async tx => {
            await replaceCredential(tx, id, final);
            waiting = revokeUserSessions(b, id);
            void waiting.catch(() => {});
            await waitFor(c, two, one);
            throw rollback;
          }), e => e === rollback);
        } finally {
          await waiting;
        }
        assert.equal((await access(h)).status, "UNAUTHENTICATED");
        assert.ok(await stored(c, next));
        assert.equal((await access(await login(b, next))).status, "PASSWORD_CHANGE_REQUIRED");
      });
    } finally {
      await c.transaction(async tx => {
        const ids = (await tx.select({ id: users.id }).from(users)
          .where(inArray(users.email, [email, other]))).map(row => row.id);
        await tx.delete(sessions).where(inArray(sessions.userId, ids));
        await tx.delete(accounts).where(inArray(accounts.userId, ids));
        await tx.delete(users).where(inArray(users.id, ids));
      });
      await empty(c);
    }
  }))));
