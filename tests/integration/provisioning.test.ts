import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { verifyPassword } from "better-auth/crypto";
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { getTestAuthEnvironment, withTestDatabase } from "../../scripts/lib/test-db";
import { createAuthInstances, provisionUser } from "../../src/server/auth/auth.config";
import { getSessionAccess, type SessionDb } from "../../src/server/auth/session";
import { generateTemporaryPassword } from "../../src/server/auth/temporary-password";
import * as schema from "../../src/server/db/schema";
import { AppError } from "../../src/server/errors/app-error";
import { uuidSchema } from "../../src/validators/common.validation";

const { users, accounts, sessions, roles, userRoles, auditLogs } = schema;
const env = getTestAuthEnvironment();
const profile = (email: string) => ({
  firstName: " Ana ", lastName: " Díaz ", phone: " 012 ", jobTitle: " Técnica ", email,
});
const address = () => randomUUID() + "@example.invalid";
const conflict = (error: unknown) => error instanceof AppError && error.code === "CONFLICT" &&
  error.statusCode === 409 && error.message === "El correo electrónico ya está registrado.";

async function snapshot(db: SessionDb) {
  return {
    users: await db.select().from(users).orderBy(users.id),
    accounts: await db.select().from(accounts).orderBy(accounts.id),
    sessions: await db.select().from(sessions).orderBy(sessions.id),
    assignments: await db.select().from(userRoles),
    evidence: await db.select().from(auditLogs),
  };
}

async function empty(db: SessionDb) {
  for (const table of Object.values(schema)) assert.equal(await db.$count(table), 0);
}

// Las conexiones protegidas ocultan los detalles SQL de posibles fallos en el runner.
function scenario(label: string, run: (a: SessionDb, b: SessionDb, email: string) => Promise<void>) {
  test(label, { timeout: 45000 }, () => withTestDatabase(async first =>
    withTestDatabase(async second => {
      const a = drizzle(first, { schema });
      const b = drizzle(second, { schema });
      const email = address();
      await empty(b);
      try {
        await run(a, b, email);
      } finally {
        // El correo único se reserva para esta prueba, incluso si falla el retorno del COMMIT.
        await b.transaction(async tx => {
          const [owned] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
          if (owned) {
            await tx.delete(accounts).where(eq(accounts.userId, owned.id));
            await tx.delete(users).where(and(eq(users.id, owned.id), eq(users.email, email)));
          }
        });
        await empty(b);
      }
    })));
}

scenario("COMMIT exterior publica identidad y credencial juntas", async (a, b, email) => {
  const password = generateTemporaryPassword();
  const input = profile(" " + email.toUpperCase() + " ");
  // @ts-expect-error Una conexión ordinaria no constituye una transacción.
  await assert.rejects(provisionUser(a, input, password, env), TypeError);
  const user = await a.transaction(async tx => {
    const result = await provisionUser(tx, input, password, env);
    uuidSchema.parse(result.id);
    assert.deepEqual(result, {
      id: result.id, firstName: "Ana", lastName: "Díaz", phone: "012",
      jobTitle: "Técnica", email, isActive: false,
    });
    assert.equal(await tx.$count(users), 1);
    assert.equal(await tx.$count(accounts), 1);
    await empty(b);
    return result;
  });
  const state = await snapshot(b);
  assert.equal(state.users.length, 1);
  const [stored] = state.users;
  assert.equal(stored.id, user.id);
  assert.equal(stored.email, email);
  assert.equal(stored.name, "Ana Díaz");
  assert.ok(!stored.isActive && stored.mustChangePassword && !stored.emailVerified);
  assert.ok([stored.temporaryPasswordExpiresAt, stored.lastLoginAt, stored.createdBy, stored.updatedBy]
    .every(value => value === null));
  assert.equal(state.accounts.length, 1);
  const [account] = state.accounts;
  assert.ok(account.accountId === user.id && account.userId === user.id && account.providerId === "credential");
  assert.ok(account.password && await verifyPassword({ hash: account.password, password }));
  assert.ok(!JSON.stringify(state).includes(password));
  assert.deepEqual([state.sessions, state.assignments, state.evidence], [[], [], []]);
  await assert.rejects(createAuthInstances(b, env).signIn({ email, password }),
    (error: unknown) => error instanceof Error && "statusCode" in error && error.statusCode === 401);
  await assert.rejects(b.transaction(tx => provisionUser(tx, profile(email), password, env)), conflict);
  assert.deepEqual(await snapshot(b), state);
});

scenario("ROLLBACK posterior elimina identidad y credencial", async (a, b, email) => {
  const failure = new Error("Fallo posterior controlado");
  await assert.rejects(a.transaction(async tx => {
    const { id } = await provisionUser(tx, profile(email), generateTemporaryPassword(), env);
    assert.equal(await tx.$count(users, eq(users.id, id)), 1);
    assert.equal(await tx.$count(accounts, eq(accounts.userId, id)), 1);
    throw failure;
  }), error => error === failure);
  await empty(b);
});

scenario("fallo real al insertar accounts no deja una identidad parcial", async (a, b, email) => {
  await b.transaction(async blocker => {
    await blocker.execute(sql`set local lock_timeout = '3s'`);
    await blocker.execute(sql`lock table public.accounts in share mode`);
    await assert.rejects(a.transaction(async tx => {
      await tx.execute(sql`set local lock_timeout = '300ms'`);
      return provisionUser(tx, profile(email), generateTemporaryPassword(), env);
    }), error => error instanceof Error && (error.cause as { code?: string })?.code === "55P03");
  });
  await empty(b);
});

scenario("temporal restringida, sesión intacta y duplicado activo sin efectos", async (a, b, email) => {
  const rollback = new Error("Reversión de activación sintética");
  await assert.rejects(a.transaction(async tx => {
    const password = generateTemporaryPassword();
    const { id } = await provisionUser(tx, profile(email), password, env);
    await tx.update(users).set({
      isActive: true, temporaryPasswordExpiresAt: new Date(Date.now() + 60000),
      createdBy: id, updatedBy: id,
    }).where(eq(users.id, id));
    const [role] = await tx.insert(roles).values({
      code: randomUUID(), name: "Prueba", isActive: true, isSystem: false,
    }).returning();
    await tx.insert(userRoles).values({ userId: id, roleId: role.id });
    const { auth, signIn } = createAuthInstances(tx, env);
    const headers = await signIn({ email, password });
    const cookie = headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
    const current = () => getSessionAccess(tx, auth, new Headers({ cookie }));
    const access = await current();
    assert.equal(access.status, "PASSWORD_CHANGE_REQUIRED");
    const before = await snapshot(tx);
    for (const duplicate of [email, " " + email.toUpperCase() + " "]) {
      await assert.rejects(provisionUser(tx, { ...profile(duplicate), firstName: "Otra" },
        generateTemporaryPassword(), env), conflict);
      assert.deepEqual(await snapshot(tx), before);
    }
    await provisionUser(tx, profile(address()), generateTemporaryPassword(), env);
    assert.deepEqual(await current(), access);
    assert.deepEqual((await snapshot(tx)).sessions, before.sessions);
    throw rollback;
  }), error => error === rollback);
  await empty(b);
});

scenario("dos altas concurrentes del mismo correo dejan un único ganador intacto", async (a, b, email) => {
  const password = generateTemporaryPassword();
  const other = generateTemporaryPassword();
  const [{ pid }] = (await b.execute(sql`select pg_backend_pid() as pid`)).rows;
  let loser: Promise<unknown> | undefined;
  let before: Awaited<ReturnType<typeof snapshot>> | undefined;
  try {
    await a.transaction(async tx => {
      await tx.execute(sql`set local statement_timeout = '10s'`);
      await provisionUser(tx, profile(email), password, env);
      before = await snapshot(tx);
      loser = b.transaction(async contender => {
        await contender.execute(sql`set local lock_timeout = '10s'`);
        await contender.execute(sql`set local statement_timeout = '12s'`);
        return provisionUser(contender, { ...profile(" " + email.toUpperCase() + " "),
          firstName: "Otra" }, other, env);
      }).catch((error: unknown) => error);
      const deadline = Date.now() + 7000;
      do {
        const result = await tx.execute(sql`
          select pg_backend_pid() = any(pg_blocking_pids(${pid}::int)) as blocked
        `);
        if (result.rows[0].blocked) return;
        await delay(25);
      } while (Date.now() < deadline);
      assert.fail("No se observó concurrencia real.");
    });
  } finally {
    if (loser) assert.ok(conflict(await loser));
  }
  const after = await snapshot(b);
  assert.deepEqual(after, before);
  assert.equal(after.users.length, 1);
  assert.equal(after.accounts.length, 1);
  assert.equal(after.accounts[0].userId, after.users[0].id);
  const hash = after.accounts[0].password;
  assert.ok(hash && await verifyPassword({ hash, password }));
  assert.ok(!await verifyPassword({ hash, password: other }));
});
