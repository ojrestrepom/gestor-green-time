import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Client } from "pg";
import { getTestAuthEnvironment, withTestDatabase } from "../../scripts/lib/test-db";
import { permissionCatalog, PERMISSIONS as P } from "../../src/constants/permissions";
import { createAuthInstances, provisionUser } from "../../src/server/auth/auth.config";
import { getSessionAccess, type SessionDb } from "../../src/server/auth/session";
import { revokeSession, signOut } from "../../src/server/auth/session.service";
import { generateTemporaryPassword } from "../../src/server/auth/temporary-password";
import { acquireAdministrationLock } from "../../src/server/db/administration-lock";
import * as schema from "../../src/server/db/schema";
import { AppError } from "../../src/server/errors/app-error";
import { syncPermissions } from "../../src/server/services/permission.service";
import { createUserWithDatabase, type CreateUserResult } from "../../src/server/services/user.service";

const { users, accounts, sessions, userRoles, roles, permissions, rolePermissions, auditLogs } = schema;
const env = getTestAuthEnvironment();
const required = [P.USERS_CREATE, P.USERS_ASSIGN_ROLES];
const codes = permissionCatalog.map(p => p.code);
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

test("alta empresarial en TEST", { timeout: 120000 }, async t =>
  withTestDatabase(first => withTestDatabase(second => withTestDatabase(async third => {
    const a = drizzle(first, { schema });
    const b = drizzle(second, { schema });
    const c = drizzle(third, { schema });
    const [one, two, three] = await Promise.all([first, second, third].map(backend));
    await empty(b);
    const addresses: string[] = [];
    function address() {
      const email = randomUUID() + "@example.invalid";
      addresses.push(email);
      return email;
    }
    const email = address();
    const password = generateTemporaryPassword();
    const obsolete = "old." + randomUUID();
    const owned: string[] = [];
    const { signIn, auth } = createAuthInstances(b, env);
    async function check(label: string, run: () => Promise<void>) {
      await t.test(label, async () => {
        try { await run(); } catch { throw new Error("Falló la comprobación de " + label); }
      });
    }

    try {
      const { actor, admin, source, basic, extra, legacy, superior } = await b.transaction(async tx => {
        const admin = (await syncPermissions(tx)).role.id;
        const rows = await tx.insert(roles).values(Array.from({ length: 5 }, () => ({
          code: randomUUID(), name: "TEST", isSystem: false, isActive: true,
        }))).returning({ id: roles.id });
        const [source, basic, extra, legacy, superior] = rows.map(r => r.id);
        owned.push(admin, source, basic, extra, legacy, superior);
        await tx.insert(permissions).values({ code: obsolete, module: "test", name: "TEST", description: "TEST" });
        await tx.insert(rolePermissions).values([
          ...required.map(permissionCode => ({ roleId: source, permissionCode })),
          { roleId: basic, permissionCode: P.USERS_CREATE },
          { roleId: extra, permissionCode: P.USERS_CREATE },
          { roleId: legacy, permissionCode: obsolete },
          { roleId: superior, permissionCode: P.ROLES_CREATE },
        ]);
        const { id: actor } = await provisionUser(tx, { ...profile, email }, password, env);
        await tx.update(users).set({ isActive: true, mustChangePassword: false }).where(eq(users.id, actor));
        await tx.insert(userRoles).values({ userId: actor, roleId: source });
        return { actor, admin, source, basic, extra, legacy, superior };
      });

      const login = async () => cookie(await signIn({ email, password }));
      let headers = await login();
      async function sessionId() {
        const access = await getSessionAccess(b, auth, headers);
        if (access.status !== "AUTHENTICATED") throw new Error("Sesión TEST inválida.");
        return access.sessionId;
      }
      const create = (roleIds = [basic], mail = address(), h = headers, db: SessionDb = a) =>
        createUserWithDatabase(db, env, h, { ...profile, email: mail, roleIds });
      async function denied(status: number, run: () => Promise<unknown>) {
        const before = await snapshot(b);
        await assert.rejects(run(), expected(status));
        assert.ok(before === await snapshot(b));
      }
      const change = (fn: (db: SessionDb) => Promise<unknown>) => b.transaction(async tx => {
        await acquireAdministrationLock(tx);
        await fn(tx);
      });
      async function grant(list: string[], db: SessionDb) {
        await db.delete(rolePermissions).where(eq(rolePermissions.roleId, source));
        if (list.length) await db.insert(rolePermissions).values(list.map(permissionCode => ({
          roleId: source, permissionCode,
        })));
      }
      const active = (db: SessionDb, value: boolean) =>
        db.update(roles).set({ isActive: value }).where(eq(roles.id, basic));

      await check("COMMIT exterior, auditoría, acceso restringido y cierre", async () => {
        const mail = address();
        const ids = [basic, extra, legacy].sort();
        const original = await b.select().from(sessions);
        let committed = false;
        let pending: Promise<CreateUserResult> | undefined;
        try {
          await b.transaction(async tx => {
            await tx.execute(sql`lock table audit_logs in share mode`);
            pending = create(ids, " " + mail.toUpperCase() + " ").then(result => {
              committed = true;
              return result;
            });
            void pending.catch(() => {});
            await blocked(tx, one, two);
            assert.equal(committed, false);
            assert.equal(await tx.$count(users, eq(users.email, mail)), 0);
          });
        } finally {
          await pending?.catch(() => {});
        }
        const result = await pending!;
        assert.deepEqual(Object.keys(result).sort(), ["email", "firstName", "lastName", "roleIds",
          "temporaryPassword", "temporaryPasswordExpiresAt", "userId"]);
        assert.deepEqual(result.roleIds, ids);
        const id = result.userId;
        const [row] = await b.select().from(users).where(eq(users.id, id));
        assert.ok(result.email === mail && row.email === mail && result.firstName === "Ana" &&
          result.lastName === "Díaz" && row.name === "Ana Díaz");
        assert.ok(row.isActive && row.mustChangePassword && !row.emailVerified && row.lastLoginAt === null);
        assert.ok(row.createdBy === actor && row.updatedBy === actor);
        assert.equal(row.temporaryPasswordExpiresAt!.getTime() - row.updatedAt.getTime(), 86400000);
        assert.equal(row.temporaryPasswordExpiresAt!.toISOString(), result.temporaryPasswordExpiresAt);
        const assigned = await b.select().from(userRoles).where(eq(userRoles.userId, id));
        assert.deepEqual(assigned.map(r => r.roleId).sort(), ids);
        assert.ok(assigned.every(r => r.assignedBy === actor && r.assignedAt));
        const events = await b.select().from(auditLogs).where(eq(auditLogs.entityId, id));
        assert.equal(events.length, 3);
        assert.ok(events.every(e => e.actorId === actor && e.entityType === "user"));
        const evidence = (action: string) => {
          const e = events.find(e => e.action === action)!;
          return [e.previousValues, e.newValues];
        };
        assert.deepEqual(evidence("users.created"), [null, { firstName: "Ana", lastName: "Díaz",
          email: mail, phone: null, jobTitle: null, isActive: false }]);
        assert.deepEqual(evidence("users.roles-changed"), [{ roleIds: [] }, { roleIds: ids }]);
        assert.deepEqual(evidence("users.activated"), [{ isActive: false }, { isActive: true }]);
        assert.ok(!((await snapshot(b)).includes(result.temporaryPassword)));
        assert.ok(JSON.stringify(original) === JSON.stringify(await b.select().from(sessions)));
        const h = cookie(await signIn({ email: mail, password: result.temporaryPassword }));
        assert.equal((await getSessionAccess(b, auth, h)).status, "PASSWORD_CHANGE_REQUIRED");
        assert.ok((await b.select().from(users).where(eq(users.id, id)))[0].lastLoginAt);
        await denied(403, () => create(ids, address(), h));
        await signOut(auth, h);
        assert.equal((await getSessionAccess(b, auth, h)).status, "UNAUTHENTICATED");
        await denied(409, () => create(ids, mail));
        await denied(409, () => create(ids, mail.toUpperCase()));
        await change(db => db.update(users).set({ isActive: false }).where(eq(users.id, id)));
        await denied(409, () => create(ids, mail));
      });

      await check("sesión ausente, revocada, vencida y estados del actor", async () => {
        await denied(401, () => create([basic], address(), new Headers()));
        await revokeSession(b, await sessionId());
        await denied(401, () => create());
        headers = await login();
        const id = await sessionId();
        await b.update(sessions).set({ createdAt: new Date(Date.now() - 90000000) }).where(eq(sessions.id, id));
        await denied(401, () => create());
        headers = await login();
        for (const state of [{ isActive: false }, { isActive: true, mustChangePassword: true,
          temporaryPasswordExpiresAt: new Date(Date.now() + 60000) }]) {
          await change(db => db.update(users).set(state).where(eq(users.id, actor)));
          await denied(403, () => create());
        }
        await change(db => db.update(users).set({ mustChangePassword: false, temporaryPasswordExpiresAt: null })
          .where(eq(users.id, actor)));
      });

      await check("el rechazo revierte la eliminación nativa de una sesión vencida", async () => {
        const id = await sessionId();
        await b.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(sessions.id, id));
        let deleted = false;
        const db = intercepted(first, statement => {
          if (statement.startsWith('delete from "sessions"')) deleted = true;
          return false;
        });
        await denied(401, () => create([basic], address(), headers, db));
        assert.ok(deleted && await b.$count(sessions, eq(sessions.id, id)) === 1);
        headers = await login();
      });

      await check("permisos conjuntos, roles activos y autoridad incluso sobre SYSTEM_ADMIN", async () => {
        for (const list of [[], ...required.map(code => [code])]) {
          await change(db => grant(list, db));
          await denied(403, () => create());
        }
        await change(db => grant(required, db));
        await denied(400, () => create([basic, randomUUID()]));
        await denied(400, () => create([basic, basic.toUpperCase()]));
        await denied(403, () => create([basic, superior]));
        await denied(403, () => create([admin]));
        await create([legacy]);
        await change(db => grant(codes, db));
        assert.deepEqual((await create([admin])).roleIds, [admin]);
        await change(db => grant(required, db));
        await b.transaction(async tx => {
          await assert.rejects(create([basic], address(), headers, tx), TypeError);
        });
      });

      await check("SYSTEM_ADMIN exige el catálogo completo aunque falten concesiones", async () => {
        await change(async tx => {
          await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, admin));
          await tx.insert(rolePermissions).values(required.map(permissionCode => ({ roleId: admin, permissionCode })));
        });
        await denied(403, () => create([admin]));
        assert.equal(await b.$count(rolePermissions, eq(rolePermissions.roleId, admin)), required.length);
        await change(tx => tx.update(roles).set({ isSystem: false }).where(eq(roles.id, admin)));
        await denied(409, () => create([admin]));
        // Restauración exclusiva de la fixture, sin recurrir al sincronizador.
        await change(async tx => {
          await tx.update(roles).set({ isSystem: true }).where(eq(roles.id, admin));
          await tx.insert(rolePermissions).values(codes.map(permissionCode => ({ roleId: admin, permissionCode })))
            .onConflictDoNothing();
        });
      });

      for (const [prefix, count] of [
        ['insert into "user_roles"', 1], ['update "users"', 1],
        ['insert into "audit_logs"', 1], ['insert into "audit_logs"', 3], ["commit", 1],
      ] as const) {
        await check("ROLLBACK posterior al aprovisionamiento en " + prefix + " #" + count, async () => {
          const before = await snapshot(b);
          let hits = 0;
          const db = intercepted(first, q => q.startsWith(prefix) && ++hits === count);
          await assert.rejects(create([basic], address(), headers, db), error =>
            error instanceof Error && !(error instanceof AppError) && !error.message.includes(password));
          assert.equal(hits, count);
          assert.ok(before === await snapshot(b));
          await change(async () => {});
        });
      }

      for (const reason of ["permiso", "rol", "sesión"]) {
        await check("revalidación tras sincronización y pérdida de " + reason, async () => {
          const id = await sessionId();
          let outcome: Promise<void> | undefined;
          try {
            await b.transaction(async tx => {
              await syncPermissions(tx);
              outcome = assert.rejects(create(), expected(reason === "permiso" ? 403 : reason === "rol" ? 400 : 401));
              void outcome.catch(() => {});
              await blocked(tx, one, two);
              if (reason === "permiso") await grant([P.USERS_CREATE], tx);
              if (reason === "rol") await active(tx, false);
              if (reason === "sesión") await revokeSession(tx, id);
              const before = await snapshot(tx);
              return before;
            }).then(async before => {
              await outcome;
              assert.ok(before === await snapshot(b));
            });
          } finally {
            await outcome?.catch(() => {});
            await change(async tx => {
              await grant(required, tx);
              await active(tx, true);
            });
            if (reason === "sesión") headers = await login();
          }
        });
      }

      await check("revocación espera al alta revalidada", async () => {
        const id = await sessionId();
        const mail = address();
        const jobs: Promise<unknown>[] = [];
        try {
          await b.transaction(async tx => {
            await tx.execute(sql`lock table audit_logs in share mode`);
            jobs.push(create([basic], mail));
            void jobs[0].catch(() => {});
            await blocked(tx, one, two);
            jobs.push(revokeSession(c, id));
            void jobs[1].catch(() => {});
            await blocked(tx, three, one);
          });
        } finally {
          await Promise.allSettled(jobs);
        }
        await Promise.all(jobs);
        assert.equal(await b.$count(users, eq(users.email, mail)), 1);
        await denied(401, () => create());
        headers = await login();
      });

      await check("altas concurrentes del mismo correo", async () => {
        const mail = address();
        const jobs: Promise<CreateUserResult>[] = [];
        try {
          await change(async tx => {
            jobs.push(create([basic], mail));
            void jobs[0].catch(() => {});
            await blocked(tx, one, two);
            jobs.push(create([basic], mail.toUpperCase(), headers, c));
            void jobs[1].catch(() => {});
            await blocked(tx, three, two);
          });
        } finally {
          await Promise.allSettled(jobs);
        }
        const results = await Promise.allSettled(jobs);
        assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
        assert.ok(results.some(r => r.status === "rejected" && expected(409)(r.reason)));
        const found = await b.select().from(users).where(eq(users.email, mail));
        assert.equal(found.length, 1);
        const id = found[0].id;
        assert.equal(await b.$count(accounts, eq(accounts.userId, id)), 1);
        const rows = await b.select().from(userRoles).where(eq(userRoles.userId, id));
        assert.deepEqual(rows.map(row => row.roleId), [basic]);
        assert.equal(await b.$count(auditLogs, eq(auditLogs.entityId, id)), 3);
        await change(async () => {});
      });
    } finally {
      await b.transaction(async tx => {
        await acquireAdministrationLock(tx);
        const ids = (await tx.select({ id: users.id }).from(users)
          .where(inArray(users.email, addresses))).map(row => row.id);
        await tx.delete(auditLogs).where(inArray(auditLogs.entityId, ids));
        await tx.delete(userRoles).where(inArray(userRoles.userId, ids));
        await tx.delete(sessions).where(inArray(sessions.userId, ids));
        await tx.delete(accounts).where(inArray(accounts.userId, ids));
        await tx.delete(users).where(inArray(users.id, ids));
        await tx.delete(rolePermissions).where(inArray(rolePermissions.roleId, owned));
        await tx.delete(roles).where(inArray(roles.id, owned));
        if (owned.length) await tx.delete(permissions).where(inArray(permissions.code, [...codes, obsolete]));
      });
      await empty(b);
    }
  }))));
