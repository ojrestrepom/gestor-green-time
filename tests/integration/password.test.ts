import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { and, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Client } from "pg";
import { getTestAuthEnvironment, withTestDatabase } from "../../scripts/lib/test-db";
import { permissionCatalog, PERMISSIONS as P } from "../../src/constants/permissions";
import { createAuthInstances, provisionUser } from "../../src/server/auth/auth.config";
import { getSessionAccess, type SessionDb } from "../../src/server/auth/session";
import { revokeSession, revokeUserSessions } from "../../src/server/auth/session.service";
import { generateTemporaryPassword } from "../../src/server/auth/temporary-password";
import { acquireAdministrationLock } from "../../src/server/db/administration-lock";
import * as schema from "../../src/server/db/schema";
import { AppError } from "../../src/server/errors/app-error";
import { getEffectivePermissions } from "../../src/server/auth/authorization.service";
import { syncPermissions } from "../../src/server/services/permission.service";
import { changePasswordWithDatabase, resetPasswordWithDatabase } from "../../src/server/services/password.service";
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
  const code = { 400: "VALIDATION_ERROR", 401: "UNAUTHORIZED", 403: "FORBIDDEN", 409: "CONFLICT" }[status];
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

test("restablecimiento administrativo en TEST", { timeout: 150000 }, t =>
  withTestDatabase(first => withTestDatabase(second => withTestDatabase(async third => {
    const a = drizzle(first, { schema });
    const b = drizzle(second, { schema });
    const c = drizzle(third, { schema });
    const [one, two, three] = await Promise.all([first, second, third].map(backend));
    await empty(c);
    const emails = Array.from({ length: 5 }, () => randomUUID() + "@example.invalid");
    const [adminMail, backupMail, operatorMail, otherMail, mail] = emails;
    const password = generateTemporaryPassword();
    const codes = permissionCatalog.map(p => p.code);
    const obsolete = randomUUID();
    const owned: string[] = [];
    const { auth, signIn } = createAuthInstances(c, env);
    const login = async (email: string, key = password) => cookie(await signIn({ email, password: key }));
    const access = (headers: Headers) => getSessionAccess(c, auth, headers);
    const wrong = (e: unknown) => e instanceof APIError && e.body?.code === "INVALID_EMAIL_OR_PASSWORD";
    const fixture = (run: (tx: SessionDb) => Promise<unknown>) => c.transaction(async tx => {
      await acquireAdministrationLock(tx);
      await run(tx);
    });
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
      const [adminId, backupId, operatorId, otherId] = await c.transaction(async tx => {
        const system = (await syncPermissions(tx)).role.id;
        const added = await tx.insert(roles).values([true, true, true, false].map(isActive => ({
          code: randomUUID(), name: "TEST", isSystem: false, isActive,
        }))).returning({ id: roles.id });
        owned.push(system, ...added.map(row => row.id));
        const [, left, right, limited, inactive] = owned;
        await tx.insert(permissions).values({ code: obsolete, name: "TEST", module: "TEST", description: "TEST" });
        await tx.insert(rolePermissions).values([
          ...codes.map((permissionCode, i) => ({ roleId: i % 2 ? left : right, permissionCode })),
          { roleId: limited, permissionCode: P.USERS_RESET_PASSWORD },
          { roleId: limited, permissionCode: obsolete },
          { roleId: inactive, permissionCode: P.ROLES_CREATE },
        ]);
        const ids: string[] = [];
        for (const email of emails.slice(0, 4)) {
          const row = await provisionUser(tx, { ...profile, email }, password, env);
          ids.push(row.id);
        }
        await tx.update(users).set({ isActive: true, mustChangePassword: false }).where(inArray(users.id, ids));
        await tx.insert(userRoles).values([
          { userId: ids[0], roleId: left }, { userId: ids[0], roleId: right },
          { userId: ids[1], roleId: system }, { userId: ids[2], roleId: limited },
        ]);
        return ids;
      });
      const [system, , , limited, inactive] = owned;
      const admin = await login(adminMail);
      const operator = await login(operatorMail);
      const other = await login(otherMail);
      const created = await createUserWithDatabase(c, env, admin, { ...profile, email: mail, roleIds: [limited] });
      const id = created.userId;
      const subject = eq(users.id, id);
      const target = async () => (await c.select().from(users).where(subject))[0];
      const events = () => c.select().from(auditLogs).where(eq(auditLogs.entityId, id));
      const reset = (h = admin, userId = id, db: SessionDb = a) =>
        resetPasswordWithDatabase(db, env, h, { userId });
      const update = (userId: string, values: Partial<typeof users.$inferInsert>) =>
        fixture(tx => tx.update(users).set(values).where(eq(users.id, userId)));
      const definitive = { mustChangePassword: false, temporaryPasswordExpiresAt: null };
      const key = randomUUID();
      const firstLogin = await login(mail, created.temporaryPassword);
      await denied(403, () => reset(firstLogin, otherId));
      await changePasswordWithDatabase(a, env, firstLogin, {
        currentPassword: created.temporaryPassword, newPassword: key,
      });
      const original = await login(mail, key);
      const another = await login(mail, key);

      await check("autorización del actor, identidad, sesión y destinatario", async () => {
        await denied(401, () => reset(new Headers()));
        await denied(403, () => reset(other));
        await denied(403, () => reset(operator, backupId));
        await denied(403, () => reset(admin, adminId.toUpperCase()));
        await denied(400, () => reset(admin, randomUUID()));
        await a.transaction(tx => assert.rejects(reset(admin, id, tx), TypeError));
        const expired = await login(operatorMail);
        const row = await access(expired);
        assert.ok(row.status === "AUTHENTICATED");
        await c.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) })
          .where(eq(sessions.id, row.sessionId));
        await denied(401, () => reset(expired));
        await revokeSession(c, row.sessionId);
        await denied(401, () => reset(expired));
        for (const userId of [operatorId, id]) {
          try {
            await update(userId, { isActive: false });
            await denied(userId === id ? 400 : 403, () => reset(operator));
          } finally {
            await update(userId, { isActive: true });
          }
        }
      });

      await check("único administrador, estado definitivo y capacidades repartidas sin sesión", async () => {
        // El actor conserva su sesión ordinaria, pero un vencimiento residual lo excluye como respaldo.
        try {
          await update(adminId, { temporaryPasswordExpiresAt: new Date() });
          await denied(409, () => reset(admin, backupId));
          for (const values of [
            { isActive: false },
            { isActive: true, mustChangePassword: true, temporaryPasswordExpiresAt: new Date(Date.now() + 60000) },
            { mustChangePassword: true, temporaryPasswordExpiresAt: new Date(0) },
            { mustChangePassword: true, temporaryPasswordExpiresAt: null },
          ]) {
            await update(backupId, values);
            await denied(409, () => reset(operator));
          }
          await update(backupId, { ...definitive, isActive: true });
          await fixture(tx => tx.delete(userRoles).where(eq(userRoles.userId, backupId)));
          await denied(409, () => reset(operator));
          await fixture(tx => tx.insert(userRoles).values({ userId: backupId, roleId: system }));
        } finally {
          await update(adminId, definitive);
          await update(backupId, { ...definitive, isActive: true });
        }
      });

      await check("cuentas ausentes, ambiguas y dañadas del destinatario y del respaldo", async () => {
        await update(backupId, { isActive: false });
        try {
          for (const userId of [adminId, id]) {
            const owns = eq(accounts.userId, userId);
            const [account] = await c.select().from(accounts).where(owns);
            for (const corrupt of [
              (tx: SessionDb) => tx.delete(accounts).where(owns),
              (tx: SessionDb) => tx.insert(accounts).values({ ...account, id: randomUUID() }),
              (tx: SessionDb) => tx.update(accounts).set({ accountId: randomUUID() }).where(owns),
              (tx: SessionDb) => tx.update(accounts).set({ password: "invalid:hash" }).where(owns),
              (tx: SessionDb) => tx.update(accounts).set({ password: null }).where(owns),
            ]) {
              try {
                await fixture(corrupt);
                await denied(409, () => reset(operator));
              } finally {
                await fixture(async tx => {
                  await tx.delete(accounts).where(owns);
                  await tx.insert(accounts).values(account);
                });
              }
            }
          }
        } finally {
          await update(backupId, { isActive: true });
        }
      });

      for (const prefix of ['update "users"', 'delete from "sessions"', 'insert into "audit_logs"', "commit"]) {
        await check("reversión de restablecimiento al fallar " + prefix, async () => {
          const before = await snapshot(c);
          let injected = false;
          const db = intercepted(first, statement => {
            if (!statement.startsWith(prefix)) return false;
            injected = true;
            return true;
          });
          await assert.rejects(reset(admin, id, db), (error: unknown) =>
            error instanceof Error && !(error instanceof AppError));
          assert.ok(injected && before === await snapshot(c));
          await fixture(async () => {});
        });
      }

      for (const reason of ["sesión", "permiso", "autoridad"]) {
        await check("revalidación tras pérdida de " + reason, async () => {
          const h = await login(operatorMail);
          const row = await access(h);
          assert.ok(row.status === "AUTHENTICATED");
          let pending: Promise<void> | undefined;
          try {
            const expectedState = await b.transaction(async tx => {
              await acquireAdministrationLock(tx);
              pending = assert.rejects(reset(h), expected(reason === "sesión" ? 401 : 403));
              void pending.catch(() => {});
              await blocked(c, one, two);
              if (reason === "sesión") await revokeSession(tx, row.sessionId);
              if (reason === "permiso") await tx.delete(userRoles).where(eq(userRoles.userId, operatorId));
              if (reason === "autoridad") await tx.insert(userRoles).values({ userId: id, roleId: system });
              return snapshot(tx);
            });
            await pending;
            assert.ok(expectedState === await snapshot(c));
          } finally {
            await pending?.catch(() => {});
            if (reason === "permiso") await fixture(tx => tx.insert(userRoles)
              .values({ userId: operatorId, roleId: limited }).onConflictDoNothing());
            if (reason === "autoridad") await fixture(tx => tx.delete(userRoles)
              .where(and(eq(userRoles.userId, id), eq(userRoles.roleId, system))));
          }
        });
      }

      async function duringReset<T>(compete: () => Promise<T>, h = admin) {
        let main: ReturnType<typeof reset> | undefined;
        let waiting: Promise<T> | undefined;
        let delivered = false;
        const before = await snapshot(c);
        try {
          await c.transaction(async tx => {
            await tx.execute(sql`lock table audit_logs in share mode`);
            main = reset(h).then(result => {
              delivered = true;
              return result;
            });
            void main.catch(() => {});
            await blocked(tx, one, three);
            waiting = compete();
            void waiting.catch(() => {});
            await blocked(tx, two, one);
            assert.ok(!delivered && before === await snapshot(tx));
            await createAuthInstances(tx, env).signIn({ email: otherMail, password });
          });
        } finally {
          await Promise.allSettled([main, waiting]);
        }
        return [await main!, await waiting!] as const;
      }

      await check("recuperación completa, permisos iguales, auditoría y rechazo de inicio concurrente", async () => {
        await fixture(tx => tx.insert(userRoles).values({ userId: id, roleId: inactive }));
        const before = await target();
        const logs = await events();
        const actorBefore = await c.select().from(users).where(eq(users.id, operatorId));
        const rolesBefore = await c.select().from(userRoles).where(eq(userRoles.userId, id)).orderBy(userRoles.roleId);
        const [result] = await duringReset(() => assert.rejects(
          createAuthInstances(b, env).signIn({ email: mail, password: key }), wrong), operator);
        assert.deepEqual(Object.keys(result).sort(), ["temporaryPassword", "temporaryPasswordExpiresAt", "userId"]);
        assert.ok(result.userId === id && /^[A-Za-z0-9_-]{24}$/.test(result.temporaryPassword));
        assert.ok(!(await snapshot(c)).includes(result.temporaryPassword));
        const after = await target();
        assert.deepEqual(after, { ...before, mustChangePassword: true,
          temporaryPasswordExpiresAt: new Date(result.temporaryPasswordExpiresAt),
          updatedAt: after.updatedAt, updatedBy: operatorId });
        assert.equal(after.temporaryPasswordExpiresAt!.getTime() - after.updatedAt.getTime(), 86400000);
        assert.deepEqual(actorBefore, await c.select().from(users).where(eq(users.id, operatorId)));
        assert.deepEqual(rolesBefore, await c.select().from(userRoles).where(eq(userRoles.userId, id)).orderBy(userRoles.roleId));
        assert.equal(await c.$count(sessions, eq(sessions.userId, id)), 0);
        for (const h of [original, another]) assert.equal((await access(h)).status, "UNAUTHENTICATED");
        for (const h of [admin, operator, other]) assert.equal((await access(h)).status, "AUTHENTICATED");
        const latest = await events();
        assert.equal(latest.length, logs.length + 1);
        const event = latest.find(e => e.action === "users.password-reset")!;
        assert.ok(event.entityType === "user" && event.actorId === operatorId);
        assert.deepEqual(event.previousValues, definitive);
        assert.deepEqual(event.newValues, { mustChangePassword: true,
          temporaryPasswordExpiresAt: result.temporaryPasswordExpiresAt });
        await assert.rejects(login(mail, key), wrong);
        const restricted = await login(mail, result.temporaryPassword);
        assert.equal((await access(restricted)).status, "PASSWORD_CHANGE_REQUIRED");
        await denied(403, () => reset(restricted, otherId));
        await changePasswordWithDatabase(a, env, restricted, {
          currentPassword: result.temporaryPassword, newPassword: password,
        });
        assert.equal((await access(await login(mail))).status, "AUTHENTICATED");
        assert.deepEqual(await getEffectivePermissions(c, id), [P.USERS_RESET_PASSWORD]);
      });

      await check("cambio personal espera y pierde su sesión ante el restablecimiento", async () => {
        const h = await login(mail);
        await duringReset(() => assert.rejects(changePasswordWithDatabase(b, env, h,
          { currentPassword: password, newPassword: randomUUID() }), expected(401)));
        assert.equal((await access(h)).status, "UNAUTHENTICATED");
      });

      await check("dos restablecimientos válidos dejan vigente solo la última temporal", async () => {
        const count = (await events()).length;
        const [earlier, last] = await duringReset(() => reset(operator, id, b));
        assert.equal((await events()).length, count + 2);
        await assert.rejects(login(mail, earlier.temporaryPassword), wrong);
        assert.equal((await access(await login(mail, last.temporaryPassword))).status, "PASSWORD_CHANGE_REQUIRED");
      });

      await check("revocación global concurrente y temporales sin vencimiento o vencidas", async () => {
        await duringReset(() => revokeUserSessions(b, id));
        for (const expiry of [null, new Date(0)]) {
          await update(id, { temporaryPasswordExpiresAt: expiry });
          const result = await reset();
          assert.equal((await access(await login(mail, result.temporaryPassword))).status, "PASSWORD_CHANGE_REQUIRED");
        }
      });

      await check("destinatario sin permisos y respaldo por unión de roles sin sesiones", async () => {
        await update(backupId, { isActive: false });
        await revokeUserSessions(c, adminId);
        assert.equal(await c.$count(sessions, eq(sessions.userId, adminId)), 0);
        const result = await reset(operator, otherId);
        assert.equal((await access(await login(otherMail, result.temporaryPassword))).status, "PASSWORD_CHANGE_REQUIRED");
        await update(backupId, { isActive: true });
      });

      await check("dos administradores intentan restablecerse mutuamente", async () => {
        const left = await login(adminMail);
        const right = await login(backupMail);
        let winner: ReturnType<typeof reset> | undefined;
        let loser: Promise<void> | undefined;
        try {
          await c.transaction(async tx => {
            await acquireAdministrationLock(tx);
            winner = reset(left, backupId);
            void winner.catch(() => {});
            await blocked(tx, one, three);
            loser = assert.rejects(reset(right, adminId, b), expected(401));
            void loser.catch(() => {});
            await blocked(tx, two, three);
          });
        } finally {
          await Promise.allSettled([winner, loser]);
        }
        const result = await winner!;
        await loser;
        assert.equal((await access(left)).status, "AUTHENTICATED");
        assert.equal((await access(right)).status, "UNAUTHENTICATED");
        const restricted = await login(backupMail, result.temporaryPassword);
        assert.equal((await access(restricted)).status, "PASSWORD_CHANGE_REQUIRED");
        assert.equal((await access(await login(adminMail))).status, "AUTHENTICATED");
        await changePasswordWithDatabase(a, env, restricted, {
          currentPassword: result.temporaryPassword, newPassword: password,
        });
      });

      await check("dos destinos, un actor y un solo administrador definitivo restante", async () => {
        // Estado inicial excepcional: actor autorizado con vencimiento residual, excluido como respaldo.
        await fixture(async tx => {
          await tx.insert(userRoles).values({ userId: operatorId, roleId: system });
          await tx.update(users).set({ temporaryPasswordExpiresAt: new Date(0) }).where(eq(users.id, operatorId));
        });
        const count = await c.$count(auditLogs);
        const prior = await c.select().from(users).where(eq(users.id, backupId));
        let winner: ReturnType<typeof reset> | undefined;
        let loser: Promise<void> | undefined;
        try {
          await c.transaction(async tx => {
            await acquireAdministrationLock(tx);
            winner = reset(operator, adminId);
            void winner.catch(() => {});
            await blocked(tx, one, three);
            loser = assert.rejects(reset(operator, backupId, b), expected(409));
            void loser.catch(() => {});
            await blocked(tx, two, three);
          });
        } finally {
          await Promise.allSettled([winner, loser]);
        }
        assert.equal((await winner!).userId, adminId);
        await loser;
        assert.equal(await c.$count(auditLogs), count + 1);
        assert.deepEqual(await c.select().from(users).where(eq(users.id, backupId)), prior);
        assert.equal((await access(operator)).status, "AUTHENTICATED");
        assert.equal((await access(await login(backupMail))).status, "AUTHENTICATED");
      });
    } finally {
      await c.transaction(async tx => {
        await acquireAdministrationLock(tx);
        const ids = (await tx.select({ id: users.id }).from(users)
          .where(inArray(users.email, emails))).map(row => row.id);
        await tx.delete(auditLogs).where(inArray(auditLogs.entityId, ids));
        await tx.delete(userRoles).where(inArray(userRoles.userId, ids));
        await tx.delete(sessions).where(inArray(sessions.userId, ids));
        await tx.delete(accounts).where(inArray(accounts.userId, ids));
        await tx.delete(users).where(inArray(users.id, ids));
        await tx.delete(rolePermissions).where(inArray(rolePermissions.roleId, owned));
        await tx.delete(roles).where(inArray(roles.id, owned));
        if (owned.length) await tx.delete(permissions).where(inArray(permissions.code, [...codes, obsolete]));
      });
      await empty(c);
    }
  }))));
