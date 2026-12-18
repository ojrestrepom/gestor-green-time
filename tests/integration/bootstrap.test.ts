import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Client } from "pg";
import { getTestAuthEnvironment, withTestDatabase } from "../../scripts/lib/test-db";
import { permissionCatalog, SYSTEM_ADMIN } from "../../src/constants/permissions";
import { createAuthInstances, provisionUser } from "../../src/server/auth/auth.config";
import { getSessionAccess, type SessionDb } from "../../src/server/auth/session";
import { signOut } from "../../src/server/auth/session.service";
import { getEffectivePermissions } from "../../src/server/auth/authorization.service";
import { bootstrapAdmin } from "../../src/server/services/bootstrap.service";
import { APIError } from "better-auth/api";
import { acquireAdministrationLock } from "../../src/server/db/administration-lock";
import * as schema from "../../src/server/db/schema";
import { AppError } from "../../src/server/errors/app-error";
import { syncPermissions } from "../../src/server/services/permission.service";
import { createUserWithDatabase } from "../../src/server/services/user.service";

const { users, accounts, sessions, userRoles, roles, permissions, rolePermissions, auditLogs } = schema;
const env = getTestAuthEnvironment();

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


async function catalog(db: SessionDb) {
  return JSON.stringify([
    await db.select().from(permissions).orderBy(permissions.code),
    await db.select().from(roles).orderBy(roles.id),
    await db.select().from(rolePermissions).orderBy(rolePermissions.permissionCode),
  ]);
}

test("inicialización privada en TEST", { timeout: 120000 }, t =>
  withTestDatabase(first => withTestDatabase(second => withTestDatabase(async third => {
    const a = drizzle(first, { schema });
    const b = drizzle(second, { schema });
    const c = drizzle(third, { schema });
    const [one, two, three] = await Promise.all([first, second, third].map(backend));
    await empty(c);
    const email = randomUUID() + "@example.invalid";
    const other = randomUUID() + "@example.invalid";
    const password = " 😀!" + randomUUID() + " ";
    const input = { ...profile, email: email.toUpperCase(), password, phone: " 001 ", jobTitle: " TI " };
    const create = (db: SessionDb = a) => bootstrapAdmin(db, env, "TEST", input);
    const marker = randomUUID();
    let roleId: string | undefined;
    let seeded = false;
    async function check(label: string, run: () => Promise<void>) {
      await t.test(label, async () => {
        try { await run(); } catch { throw new Error("Falló la comprobación de " + label); }
      });
    }
    async function denied() {
      const before = await snapshot(c);
      const config = await catalog(c);
      await assert.rejects(create(), (e: unknown) => e instanceof AppError && e.code === "CONFLICT");
      assert.ok(before === await snapshot(c) && config === await catalog(c));
    }
    try {
      await check("identidad, configuración y conexión raíz obligatorias", async () => {
        await assert.rejects(bootstrapAdmin(a, env, "DEV", input));
        await assert.rejects(bootstrapAdmin(a, {}, "TEST", input));
        await a.transaction(tx => assert.rejects(create(tx), TypeError));
        await first.query("set search_path = public, pg_catalog");
        try {
          await assert.rejects(create(), /search_path/);
        } finally {
          await first.query("set search_path = public");
        }
        await empty(c);
      });

      await check("catálogo ausente, rol inexistente, inactivo, desprotegido o incompleto", async () => {
        await denied();
        await c.insert(permissions).values(permissionCatalog);
        seeded = true;
        await denied();
        const [role] = await c.insert(roles).values({ ...SYSTEM_ADMIN, isActive: false }).returning();
        roleId = role.id;
        await c.insert(rolePermissions).values(codes.map(permissionCode => ({ roleId: role.id, permissionCode })));
        await denied();
        await c.update(roles).set({ isActive: true, isSystem: false }).where(eq(roles.id, role.id));
        await denied();
        await c.update(roles).set({ isSystem: true }).where(eq(roles.id, role.id));
        await c.delete(rolePermissions).where(eq(rolePermissions.permissionCode, codes[0]));
        await denied();
        await c.delete(permissions).where(eq(permissions.code, codes[0]));
        await denied();
        await syncPermissions(c);
      });

      await check("evidencia previa y verificaciones incompatibles", async () => {
        await c.insert(auditLogs).values({ id: marker, action: "system.admin-created",
          actorId: null, entityId: marker, entityType: "user" });
        await denied();
        await c.delete(auditLogs).where(eq(auditLogs.id, marker));
        await c.insert(schema.verifications).values({ id: marker, identifier: marker,
          value: marker, expiresAt: new Date() });
        await denied();
        await c.delete(schema.verifications).where(eq(schema.verifications.id, marker));
      });

      await check("usuario ordinario con credencial o sin ella", async () => {
        const created = await c.transaction(tx => provisionUser(tx, { ...profile, email: other }, password, env));
        await c.update(users).set({ isActive: true }).where(eq(users.id, created.id));
        await denied();
        await c.delete(accounts).where(eq(accounts.userId, created.id));
        await denied();
        await c.delete(users).where(eq(users.id, created.id));
      });

      for (const prefix of ['insert into "user_roles"', 'update "users"', 'select distinct',
        'insert into "audit_logs"', 'select count(*) as count from "audit_logs"', "commit"]) {
        await check("reversión antes de " + prefix, async () => {
          let injected = false;
          let audited = false;
          const db = intercepted(first, q => {
            if (q.startsWith('insert into "audit_logs"')) audited = true;
            if (!q.startsWith(prefix) || (prefix.startsWith("select count") && !audited)) return false;
            injected = true;
            return true;
          });
          const before = await snapshot(c);
          await assert.rejects(create(db));
          assert.ok(injected && before === await snapshot(c));
          await b.transaction(tx => acquireAdministrationLock(tx));
        });
      }

      await check("revalidación tras esperar la sincronización y rechazo sin reparación", async () => {
        let pending: Promise<void> | undefined;
        try {
          await b.transaction(async tx => {
            await syncPermissions(tx);
            pending = assert.rejects(create(), { code: "CONFLICT" });
            void pending.catch(() => {});
            await blocked(c, one, two);
            await tx.update(roles).set({ isActive: false }).where(eq(roles.id, roleId!));
          });
        } finally {
          await pending;
        }
        await denied();
        await syncPermissions(c);
      });

      await check("dos inicializaciones, un COMMIT y cuatro registros empresariales", async () => {
        const config = await catalog(c);
        const before = await snapshot(c);
        let winner: ReturnType<typeof create> | undefined;
        let loser: Promise<void> | undefined;
        let delivered = false;
        try {
          await c.transaction(async tx => {
            await tx.execute(sql`lock table audit_logs in share mode`);
            winner = create().then(result => {
              delivered = true;
              return result;
            });
            void winner.catch(() => {});
            await blocked(tx, one, three);
            loser = assert.rejects(bootstrapAdmin(b, env, "TEST", { ...input, email: other }), { code: "CONFLICT" });
            void loser.catch(() => {});
            await blocked(tx, two, one);
            assert.ok(!delivered && before === await snapshot(tx));
          });
        } finally {
          await Promise.allSettled([winner, loser]);
        }
        const result = await winner!;
        await loser;
        const [user] = await c.select().from(users);
        assert.deepEqual(result, { userId: user.id, firstName: "Ana", lastName: "Díaz", email, roleId });
        assert.ok(user.isActive && !user.mustChangePassword && !user.temporaryPasswordExpiresAt &&
          !user.emailVerified && !user.lastLoginAt && !user.createdBy && !user.updatedBy);
        assert.ok(user.phone === "001" && user.jobTitle === "TI");
        const [account] = await c.select().from(accounts);
        assert.ok(account.providerId === "credential" && account.accountId === user.id &&
          account.userId === user.id && account.password && !account.accessToken && !account.refreshToken && !account.idToken);
        const [assignment] = await c.select().from(userRoles);
        assert.ok(assignment.roleId === roleId && assignment.userId === user.id && !assignment.assignedBy);
        const [event] = await c.select().from(auditLogs);
        assert.ok(event.actorId === null && event.entityId === user.id && event.entityType === "user" &&
          event.action === "system.admin-created" && event.previousValues === null);
        assert.deepEqual(event.newValues, { firstName: "Ana", lastName: "Díaz", email, isActive: true });
        for (const table of [users, accounts, userRoles, auditLogs]) assert.equal(await c.$count(table), 1);
        for (const table of [sessions, schema.verifications, schema.rateLimits]) assert.equal(await c.$count(table), 0);
        assert.ok(config === await catalog(c) && !(await snapshot(c)).includes(password));
        assert.deepEqual(await getEffectivePermissions(c, user.id), [...codes].sort());
        await denied();
        await c.update(users).set({ isActive: false }).where(eq(users.id, user.id));
        await denied();
        await c.update(users).set({ isActive: true }).where(eq(users.id, user.id));
      });

      await check("autenticación posterior, alta ordinaria coordinada y cierre", async () => {
        const { auth, signIn } = createAuthInstances(a, env);
        await assert.rejects(signIn({ email, password: randomUUID() }),
          (e: unknown) => e instanceof APIError && e.body?.code === "INVALID_EMAIL_OR_PASSWORD");
        const h = cookie(await signIn({ email, password }));
        const access = await getSessionAccess(a, auth, h);
        assert.ok(access.status === "AUTHENTICATED");
        const [user] = await c.select().from(users).where(eq(users.id, access.userId));
        assert.ok(user.lastLoginAt && !user.mustChangePassword);
        assert.deepEqual(await getEffectivePermissions(c, user.id), [...codes].sort());
        let ordinary: ReturnType<typeof createUserWithDatabase> | undefined;
        try {
          await c.transaction(async tx => {
            await acquireAdministrationLock(tx);
            ordinary = createUserWithDatabase(b, env, h, { ...profile, email: other, roleIds: [roleId!] });
            void ordinary.catch(() => {});
            await blocked(tx, two, three);
          });
        } finally {
          await ordinary?.catch(() => {});
        }
        const result = await ordinary!;
        const [created] = await c.select().from(users).where(eq(users.id, result.userId));
        assert.ok(created.mustChangePassword && created.temporaryPasswordExpiresAt && created.createdBy === user.id);
        await signOut(auth, h);
        assert.equal((await getSessionAccess(a, auth, h)).status, "UNAUTHENTICATED");
        assert.equal(await c.$count(sessions), 0);
      });
    } finally {
      await c.transaction(async tx => {
        await acquireAdministrationLock(tx);
        const ids = (await tx.select({ id: users.id }).from(users)
          .where(inArray(users.email, [email, other]))).map(row => row.id);
        await tx.delete(schema.verifications).where(eq(schema.verifications.id, marker));
        await tx.delete(auditLogs).where(inArray(auditLogs.entityId, [...ids, marker]));
        await tx.delete(userRoles).where(inArray(userRoles.userId, ids));
        await tx.delete(sessions).where(inArray(sessions.userId, ids));
        await tx.delete(accounts).where(inArray(accounts.userId, ids));
        await tx.delete(users).where(inArray(users.id, ids));
        if (roleId) {
          await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
          await tx.delete(roles).where(eq(roles.id, roleId));
        }
        if (seeded) await tx.delete(permissions).where(inArray(permissions.code, codes));
      });
      await empty(c);
    }
  }))));
