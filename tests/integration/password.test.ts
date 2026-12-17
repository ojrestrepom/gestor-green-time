import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Client } from "pg";
import { getTestAuthEnvironment, withTestDatabase } from "../../scripts/lib/test-db";
import { PERMISSIONS as P } from "../../src/constants/permissions";
import { createAuthInstances, provisionUser } from "../../src/server/auth/auth.config";
import { getSessionAccess, type SessionDb } from "../../src/server/auth/session";
import { revokeSession } from "../../src/server/auth/session.service";
import { generateTemporaryPassword } from "../../src/server/auth/temporary-password";
import { acquireAdministrationLock } from "../../src/server/db/administration-lock";
import * as schema from "../../src/server/db/schema";
import { AppError } from "../../src/server/errors/app-error";
import { getEffectivePermissions } from "../../src/server/auth/authorization.service";
import { changePasswordWithDatabase } from "../../src/server/services/password.service";
import { APIError } from "better-auth/api";
import { createUserWithDatabase } from "../../src/server/services/user.service";

const { users, accounts, sessions, userRoles, roles, permissions, rolePermissions, auditLogs } = schema;
const env = getTestAuthEnvironment();
const required = [P.USERS_CREATE, P.USERS_ASSIGN_ROLES];

const profile = { firstName: " Ana ", lastName: " Díaz " };

function cookie(headers: Headers) {
  return new Headers({ cookie: headers.getSetCookie().map(c => c.split(";")[0]).join("; ") });
}

async function empty(db: SessionDb) {
  for (const table of Object.values(schema)) assert.equal(await db.$count(table), 0);
}

async function snapshot(db: SessionDb) {
  return JSON.stringify([
    await db.select().from(users).orderBy(users.id),
    await db.select().from(accounts).orderBy(accounts.id),
    await db.select().from(userRoles).orderBy(userRoles.userId, userRoles.roleId),
    await db.select().from(auditLogs).orderBy(auditLogs.id),
    await db.select().from(sessions).orderBy(sessions.id),
  ]);
}

function expected(status: number) {
  const code = { 400: "VALIDATION_ERROR", 401: "UNAUTHORIZED", 403: "FORBIDDEN", }[status];
  return (e: unknown) => e instanceof AppError && e.code === code && e.statusCode === status;
}

// Solo en TEST. Se intercepta el envío al cliente real, sin alterar el servicio.
function intercepted(client: Client, fail: (statement: string) => boolean) {
  return drizzle(new Proxy(client, {
    get(target, key) {
      if (key !== "query") return Reflect.get(target, key);
      return (q: string | { text: string }, ...args: unknown[]) => {
        if (fail(typeof q === "string" ? q : q.text)) return target.query("select 1/0");
        return Reflect.apply(target.query, target, [q, ...args]);
      };
    },
  }), { schema });
}

async function backend(client: Client): Promise<number> {
  await client.query("set statement_timeout = '15s'");
  return (await client.query("select pg_backend_pid() as pid")).rows[0].pid;
}

async function blocked(observer: SessionDb, waiter: number, holder: number) {
  const deadline = Date.now() + 8000;
  do {
    const result = await observer.execute(sql`select ${holder}::int = any(pg_blocking_pids(${waiter}::int)) as waiting`);
    if (result.rows[0].waiting) return;
    await delay(15);
  } while (Date.now() < deadline);
  throw new Error("No se observó el bloqueo esperado.");
}

test("cambio personal en TEST", { timeout: 120000 }, t =>
  withTestDatabase(first => withTestDatabase(second => withTestDatabase(async third => {
    const a = drizzle(first, { schema });
    const b = drizzle(second, { schema });
    const c = drizzle(third, { schema });
    const [one, two, three] = await Promise.all([first, second, third].map(backend));
    await empty(c);
    const address = () => randomUUID() + "@example.invalid";
    const adminEmail = address();
    const email = address();
    const plainEmail = address();
    const adminKey = generateTemporaryPassword();
    const roleId = randomUUID();
    const permanent = " Ａ!" + randomUUID() + " ";
    const voluntary = randomUUID();
    const { auth, signIn } = createAuthInstances(c, env);
    const login = async (password: string, target = email) => cookie(await signIn({ email: target, password }));
    const access = (headers: Headers) => getSessionAccess(c, auth, headers);
    const wrong = (e: unknown) => e instanceof APIError && e.body?.code === "INVALID_EMAIL_OR_PASSWORD";
    const change = (headers: Headers, currentPassword: string, newPassword: string, db: SessionDb = a) =>
      changePasswordWithDatabase(db, env, headers, { currentPassword, newPassword });

    async function check(label: string, run: () => Promise<void>) {
      await t.test(label, async () => {
        try { await run(); } catch { throw new Error("Falló la comprobación de " + label); }
      });
    }
    async function denied(status: number, run: () => Promise<unknown>) {
      const before = await snapshot(c);
      await assert.rejects(run(), expected(status));
      assert.ok(await snapshot(c) === before);
    }
    try {
      const plainId = await c.transaction(async tx => {
        await acquireAdministrationLock(tx);
        await tx.insert(permissions).values(required.map(code => ({
          code, name: code, description: "TEST", module: "TEST",
        })));
        await tx.insert(roles).values({ id: roleId, name: "TEST", code: roleId, isSystem: false, isActive: true });
        await tx.insert(rolePermissions).values(required.map(permissionCode => ({ roleId, permissionCode })));
        const admin = await provisionUser(tx, { ...profile, email: adminEmail }, adminKey, env);
        const plain = await provisionUser(tx, { ...profile, email: plainEmail }, adminKey, env);
        await tx.update(users).set({ isActive: true, mustChangePassword: false })
          .where(inArray(users.id, [admin.id, plain.id]));
        await tx.insert(userRoles).values({ userId: admin.id, roleId });
        return plain.id;
      });
      const admin = await login(adminKey, adminEmail);
      const { userId, temporaryPassword: temporary, temporaryPasswordExpiresAt: expiry } =
        await createUserWithDatabase(c, env, admin, { ...profile, email, roleIds: [roleId] });
      const subject = eq(users.id, userId);
      const ownSessions = eq(sessions.userId, userId);
      const user = async () => (await c.select().from(users).where(subject))[0];
      const evidence = () => c.select().from(auditLogs).where(eq(auditLogs.entityId, userId));
      const state = { mustChangePassword: false, temporaryPasswordExpiresAt: null };
      const restricted = await login(temporary);
      const secondCookie = await login(temporary);
      const attempt = (db: SessionDb = a) => change(restricted, temporary, permanent, db);
      const fixture = (values: Partial<typeof users.$inferInsert>) => c.transaction(async tx => {
        await acquireAdministrationLock(tx);
        await tx.update(users).set(values).where(subject);
      });

      await check("sesión ausente, inválida, revocada, expirada o fuera del límite absoluto", async () => {
        await denied(401, () => change(new Headers(), temporary, permanent));
        await denied(401, () => change(new Headers({ cookie: restricted.get("cookie") + "invalid" }), temporary, permanent));
        const h = await login(temporary);
        const accessRow = await access(h);
        assert.ok(accessRow.status === "PASSWORD_CHANGE_REQUIRED");
        const own = eq(sessions.id, accessRow.sessionId);
        await c.update(sessions).set({ createdAt: new Date(Date.now() - 90000000) }).where(own);
        await denied(401, () => change(h, temporary, permanent));
        await c.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) }).where(own);
        await denied(401, () => change(h, temporary, permanent));
        await revokeSession(c, accessRow.sessionId);
        await denied(401, () => change(h, temporary, permanent));
      });

      await check("cuenta inactiva, vencimiento ausente o vencido", async () => {
        try {
          for (const values of [{ isActive: false }, { isActive: true, temporaryPasswordExpiresAt: null },
            { temporaryPasswordExpiresAt: new Date(Date.now() - 1000) }]) {
            await fixture(values);
            await denied(403, attempt);
          }
        } finally {
          await fixture({ isActive: true, temporaryPasswordExpiresAt: new Date(expiry) });
        }
      });

      await check("clave incorrecta, inválida, idéntica, suplantación, ruta nativa y transacción anidada", async () => {
        await denied(400, () => change(restricted, randomUUID(), permanent));
        await denied(400, () => change(restricted, temporary, "short"));
        await denied(400, () => change(restricted, temporary, temporary));
        const input = { currentPassword: temporary, newPassword: permanent, userId: plainId };
        await denied(400, () => changePasswordWithDatabase(a, env, restricted, input));
        const before = await snapshot(c);
        await a.transaction(tx => assert.rejects(attempt(tx), TypeError));
        await assert.rejects(auth.api.changePassword({ headers: restricted,
          body: { currentPassword: temporary, newPassword: permanent } }),
        (e: unknown) => e instanceof APIError && e.body?.code === "OPERATION_NOT_ALLOWED");
        assert.ok(before === await snapshot(c));
      });

      for (const prefix of ['update "users"', 'delete from "sessions"', 'insert into "audit_logs"', "commit"]) {
        await check("reversión al fallar " + prefix, async () => {
          const before = await snapshot(c);
          let injected = false;
          const db = intercepted(first, statement => {
            if (!statement.startsWith(prefix)) return false;
            injected = true;
            return true;
          });
          await assert.rejects(attempt(db), (e: unknown) => e instanceof Error && !(e instanceof AppError)
            && ![temporary, permanent].some(v => e.message.includes(v)));
          assert.ok(injected && before === await snapshot(c));
          assert.equal((await access(restricted)).status, "PASSWORD_CHANGE_REQUIRED");
        });
      }

      await check("revocación individual durante la espera", async () => {
        const h = await login(temporary);
        const row = await access(h);
        assert.ok(row.status === "PASSWORD_CHANGE_REQUIRED");
        let pending: Promise<void> | undefined;
        try {
          await b.transaction(async tx => {
            await revokeSession(tx, row.sessionId);
            pending = assert.rejects(change(h, temporary, permanent), expected(401));
            void pending.catch(() => {});
            await blocked(c, one, two);
          });
        } finally {
          await pending;
        }
        assert.equal((await access(h)).status, "UNAUTHENTICATED");
        assert.equal((await evidence()).length, 3);
      });

      await check("vencimiento mientras espera la escritura de auditoría", async () => {
        const until = Date.now() + 2500;
        await fixture({ temporaryPasswordExpiresAt: new Date(until) });
        const before = await snapshot(c);
        let pending: Promise<void> | undefined;
        try {
          await b.transaction(async tx => {
            await tx.execute(sql`lock table audit_logs in share mode`);
            pending = assert.rejects(attempt(), expected(403));
            void pending.catch(() => {});
            await blocked(c, one, two);
            await delay(Math.max(0, until - Date.now() + 10));
          });
          await pending;
          assert.ok(before === await snapshot(c));
        } finally {
          await pending?.catch(() => {});
          await fixture({ temporaryPasswordExpiresAt: new Date(expiry) });
        }
      });

      async function verifyChange(before: typeof users.$inferSelect, previousCookies: Headers[]) {
        const after = await user();
        assert.deepEqual(after, { ...before, ...state, updatedBy: userId, updatedAt: after.updatedAt });
        assert.ok(after.updatedAt >= before.updatedAt);
        assert.equal(await c.$count(sessions, ownSessions), 0);
        for (const headers of previousCookies) assert.equal((await access(headers)).status, "UNAUTHENTICATED");
        assert.equal((await access(admin)).status, "AUTHENTICATED");
        const assigned = await c.select().from(userRoles).where(eq(userRoles.userId, userId));
        assert.deepEqual(assigned.map(row => row.roleId), [roleId]);
        const events = await evidence();
        assert.equal(events.length, before.mustChangePassword ? 4 : 5);
        const changes = events.filter(e => e.action === "users.password-changed");
        assert.equal(changes.length, events.length - 3);
        assert.ok(changes.every(e => e.actorId === userId && e.entityType === "user"));
        const event = changes.find(e =>
          (e.previousValues as typeof state).mustChangePassword === before.mustChangePassword)!;
        assert.deepEqual(event.previousValues, { mustChangePassword: before.mustChangePassword,
          temporaryPasswordExpiresAt: before.temporaryPasswordExpiresAt?.toISOString() ?? null });
        assert.deepEqual(event.newValues, state);
      }

      await check("alta y cambio obligatorio con dos solicitudes concurrentes y un solo COMMIT", async () => {
        const before = await user();
        assert.equal((await access(restricted)).status, "PASSWORD_CHANGE_REQUIRED");
        const original = await snapshot(c);
        let firstResult: ReturnType<typeof attempt> | undefined;
        let secondResult: Promise<void> | undefined;
        let returned = false;
        try {
          await c.transaction(async tx => {
            await tx.execute(sql`lock table audit_logs in share mode`);
            firstResult = attempt().then(result => {
              returned = true;
              return result;
            });
            void firstResult.catch(() => {});
            await blocked(tx, one, three);
            secondResult = assert.rejects(attempt(b), expected(401));
            void secondResult.catch(() => {});
            await blocked(tx, two, one);
            assert.ok(!returned && original === await snapshot(tx));
          });
        } finally {
          await Promise.allSettled([firstResult, secondResult]);
        }
        assert.deepEqual(await firstResult, { reauthenticationRequired: true });
        await secondResult;
        await verifyChange(before, [restricted, secondCookie]);
        await assert.rejects(login(temporary), wrong);
        const h = await login(permanent);
        assert.equal((await access(h)).status, "AUTHENTICATED");
        assert.deepEqual(await getEffectivePermissions(c, userId), [...required].sort());
      });

      await check("cambio voluntario, equivalencia NFKC e inicio concurrente con la clave sustituida", async () => {
        const h = await login(permanent);
        const other = await login(permanent);
        await denied(400, () => change(h, permanent, permanent.replace("Ａ", "A")));
        const before = await user();
        let pending: ReturnType<typeof change> | undefined;
        let waiting: Promise<void> | undefined;
        try {
          await c.transaction(async tx => {
            await tx.execute(sql`lock table audit_logs in share mode`);
            pending = change(h, permanent, voluntary);
            void pending.catch(() => {});
            await blocked(tx, one, three);
            waiting = assert.rejects(createAuthInstances(b, env).signIn({ email, password: permanent }), wrong);
            void waiting.catch(() => {});
            await blocked(tx, two, one);
          });
        } finally {
          await Promise.allSettled([pending, waiting]);
        }
        assert.deepEqual(await pending, { reauthenticationRequired: true });
        await waiting;
        await verifyChange(before, [h, other]);
        await assert.rejects(login(permanent), wrong);
        assert.equal((await access(await login(voluntary))).status, "AUTHENTICATED");
      });

      await check("cambio personal sin permisos RBAC", async () => {
        assert.deepEqual(await getEffectivePermissions(c, plainId), []);
        const h = await login(adminKey, plainEmail);
        const key = randomUUID();
        assert.deepEqual(await change(h, adminKey, key), { reauthenticationRequired: true });
        assert.equal((await access(h)).status, "UNAUTHENTICATED");
        assert.equal((await access(await login(key, plainEmail))).status, "AUTHENTICATED");
        assert.equal((await access(admin)).status, "AUTHENTICATED");
      });
    } finally {
      await c.transaction(async tx => {
        await acquireAdministrationLock(tx);
        const ids = (await tx.select({ id: users.id }).from(users)
          .where(inArray(users.email, [adminEmail, email, plainEmail]))).map(row => row.id);
        await tx.delete(auditLogs).where(inArray(auditLogs.entityId, ids));
        await tx.delete(userRoles).where(inArray(userRoles.userId, ids));
        await tx.delete(sessions).where(inArray(sessions.userId, ids));
        await tx.delete(accounts).where(inArray(accounts.userId, ids));
        await tx.delete(users).where(inArray(users.id, ids));
        await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
        const removed = await tx.delete(roles).where(eq(roles.id, roleId)).returning({ id: roles.id });
        if (removed.length) await tx.delete(permissions).where(inArray(permissions.code, required));
      });
      await empty(c);
    }
  }))));
