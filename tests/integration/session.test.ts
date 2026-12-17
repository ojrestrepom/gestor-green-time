import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { getTestAuthEnvironment, withTestDatabase } from "../../scripts/lib/test-db";
import { createAuthInstances, provisionUser } from "../../src/server/auth/auth.config";
import { credentialStatus, getSessionAccess } from "../../src/server/auth/session";
import { revokeSession, revokeUserSessions, signOut } from "../../src/server/auth/session.service";
import * as schema from "../../src/server/db/schema";
import { passwordSchema } from "../../src/validators/common.validation";

const { users, sessions, accounts } = schema;
const day = 86_400_000;
const forbidden = (error: unknown) => error instanceof APIError &&
  error.statusCode === 403 && error.body?.code === "OPERATION_NOT_ALLOWED";

function cookie(headers: Headers) {
  return new Headers({ cookie: headers.getSetCookie().map(c => c.split(";")[0]).join("; ") });
}

test("Sesiones empresariales en TEST", async (t) => {
  const env = getTestAuthEnvironment();
  const rollback = new Error("Fin de fixture");
  const email = randomUUID() + "@example.invalid";
  const suffix = randomUUID();
  const password = "Ａ" + suffix;
  const equivalent = "A" + suffix;
  const login = { email, password };
  const profile = { firstName: "Prueba", lastName: "Temporal" };
  const other = { email: randomUUID() + "@example.invalid", password: randomUUID() };
  async function check(label: string, run: () => Promise<void>) {
    let ok = false;
    await t.test(label, async () => {
      try {
        await run();
        ok = true;
      } catch {
        // No propagar entradas, cookies ni errores SQL al informe del runner.
        throw new Error("Falló la comprobación de " + label);
      }
    });
    if (!ok) throw new Error(label);
  }

  await withTestDatabase(async client => {
    const db = drizzle(client, { schema });
    try {
      await db.transaction(async tx => {
        const { auth, signIn } = createAuthInstances(tx, env);
        const id = (await provisionUser(tx, { ...profile, email }, password, env)).id;
        const otherId = (await provisionUser(tx, { ...profile, email: other.email }, other.password, env)).id;
        const edit = async (fields: Partial<typeof users.$inferInsert>) => {
          await tx.update(users).set(fields).where(eq(users.id, id));
        };
        const last = async () => (await tx.select({ time: users.lastLoginAt })
          .from(users).where(eq(users.id, id)))[0].time?.getTime();
        const access = (h: Headers) => getSessionAccess(tx, auth, h);
        const count = () => tx.$count(sessions, eq(sessions.userId, id));
        const row = async (key: string) => (await tx.select().from(sessions)
          .where(eq(sessions.id, key)))[0];
        async function rejected(input = login) {
          const before = [await count(), await last()];
          await assert.rejects(signIn(input), (error: unknown) =>
            error instanceof APIError && error.statusCode === 401 &&
            error.body?.code === "INVALID_EMAIL_OR_PASSWORD");
          assert.deepEqual([await count(), await last()], before);
        }
        await check("inactividad y credenciales temporales no verificables", async () => {
          await edit({ mustChangePassword: false });
          await rejected();
          await edit({ isActive: true, mustChangePassword: true });
          await rejected();
          await edit({ temporaryPasswordExpiresAt: new Date(Date.now() - 1000) });
          await rejected();
          for (const date of [new Date(), new Date(NaN)]) {
            assert.equal(credentialStatus({ isActive: true, mustChangePassword: true,
              temporaryPasswordExpiresAt: date }), "DENIED");
          }
          assert.equal(await last(), undefined);
        });

        await edit({ mustChangePassword: false, temporaryPasswordExpiresAt: null });
        await check("reversión conjunta de sesión y último acceso", async () => {
          await assert.rejects(tx.transaction(async nested => {
            await createAuthInstances(nested, env).signIn(login);
            assert.equal(await count(), 1);
            assert.ok(await last());
            throw rollback;
          }), e => e === rollback);
          assert.equal(await count(), 0);
          assert.equal(await last(), undefined);
        });

        let first = new Headers();
        let firstId = "";
        await check("NFKC oficial, acceso normal y rechazos sin efectos", async () => {
          assert.ok(passwordSchema.safeParse(password).success && passwordSchema.safeParse(equivalent).success);
          first = cookie(await signIn({ email, password: equivalent, rememberMe: true }));
          const time = await last();
          assert.ok(time);
          const current = await access(first);
          assert.ok(current.status === "AUTHENTICATED" && current.userId === id);
          firstId = current.sessionId;
          assert.equal(await last(), time);
          await rejected({ email, password: "B" + suffix });
          await rejected({ email: randomUUID() + "@example.invalid", password });
        });

        await check("sin cookie, firma inválida y nueva instancia", async () => {
          assert.equal((await access(new Headers())).status, "UNAUTHENTICATED");
          const invalid = new Headers({ cookie: first.get("cookie")! + "invalid" });
          assert.equal((await access(invalid)).status, "UNAUTHENTICATED");
          const fresh = createAuthInstances(tx, env);
          assert.equal((await getSessionAccess(tx, fresh.auth, first)).status, "AUTHENTICATED");
        });

        await check("24 horas sin renovación ni extensión con rememberMe", async () => {
          for (const rememberMe of [false, true]) {
            const h = cookie(await signIn({ ...login, rememberMe }));
            const current = await access(h);
            assert.ok(current.status === "AUTHENTICATED");
            const key = current.sessionId;
            const session = await row(key);
            const ttl = session.expiresAt.getTime() - session.createdAt.getTime();
            assert.ok(ttl <= day && ttl > day - 5000);
            const now = Date.now();
            await tx.update(sessions).set({
              createdAt: new Date(now - day + 60000), expiresAt: new Date(now + 60000),
            }).where(eq(sessions.id, key));
            const before = await last();
            assert.equal((await access(h)).status, "AUTHENTICATED");
            assert.equal((await row(key)).expiresAt.getTime(), now + 60000);
            assert.equal(await last(), before);
            await tx.update(sessions).set(rememberMe
              ? { createdAt: new Date(now - day) } : { expiresAt: new Date(now - 1) })
              .where(eq(sessions.id, key));
            assert.equal((await access(h)).status, "UNAUTHENTICATED");
          }
        });

        await check("estado actual, acceso restringido y vías nativas", async () => {
          await edit({ isActive: false });
          assert.equal((await access(first)).status, "DENIED");
          await edit({ isActive: true, mustChangePassword: true, lastLoginAt: null,
            temporaryPasswordExpiresAt: new Date(Date.now() + 60000) });
          assert.equal((await access(first)).status, "PASSWORD_CHANGE_REQUIRED");
          const h = cookie(await signIn(login));
          assert.ok(await last());
          assert.equal((await access(h)).status, "PASSWORD_CHANGE_REQUIRED");
          const account = async () => (await tx.select().from(accounts).where(eq(accounts.userId, id)))[0];
          const before = await account();
          const newPassword = randomUUID();
          await assert.rejects(auth.api.changePassword({
            headers: h, body: { currentPassword: password, newPassword },
          }), forbidden);
          await assert.rejects(auth.api.setPassword({ headers: h, body: { newPassword } }), forbidden);
          await assert.rejects(auth.api.resetPassword({ body: { newPassword, token: randomUUID() } }), forbidden);
          await assert.rejects(auth.api.updateUser({ headers: h, body: { name: "Cambio" } }), forbidden);
          assert.ok((await account()).password === before.password);
          await signOut(auth, h);
          assert.equal((await access(h)).status, "UNAUTHENTICATED");
          for (const date of [new Date(Date.now() - 1), null]) {
            await edit({ temporaryPasswordExpiresAt: date });
            assert.equal((await access(first)).status, "DENIED");
            await rejected();
          }
          await edit({ mustChangePassword: false });
          assert.equal((await access(first)).status, "AUTHENTICATED");
        });

        await check("revocación selectiva, global e idempotente", async () => {
          await tx.update(users).set({ isActive: true, mustChangePassword: false })
            .where(eq(users.id, otherId));
          const independent = cookie(await signIn(other));
          const second = cookie(await signIn(login));
          await revokeSession(tx, randomUUID());
          for (let i = 0; i < 2; i++) await revokeSession(tx, firstId);
          assert.equal((await access(first)).status, "UNAUTHENTICATED");
          assert.equal((await access(second)).status, "AUTHENTICATED");
          assert.equal((await access(independent)).status, "AUTHENTICATED");
          for (let i = 0; i < 2; i++) await revokeUserSessions(tx, id);
          assert.equal(await count(), 0);
          assert.equal((await access(second)).status, "UNAUTHENTICATED");
          assert.equal((await access(independent)).status, "AUTHENTICATED");
          await edit({ isActive: false });
          await tx.update(users).set({ isActive: false }).where(eq(users.id, otherId));
          assert.equal((await access(independent)).status, "DENIED");
          assert.ok((await signOut(auth, independent)).getSetCookie().length);
          await signOut(auth, independent);
          assert.equal((await access(independent)).status, "UNAUTHENTICATED");
        });
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
    assert.equal(await db.$count(users, eq(users.email, email)), 0);
    assert.equal(await db.$count(users, eq(users.email, other.email)), 0);
  });
});
