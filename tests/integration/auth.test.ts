import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { APIError } from "better-auth/api";
import { verifyPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { getTestAuthEnvironment, withTestDatabase } from "../../scripts/lib/test-db";
import { createAuthInstances, provisionUser } from "../../src/server/auth/auth.config";
import * as schema from "../../src/server/db/schema";
import { uuidSchema } from "../../src/validators/common.validation";

const { users, accounts, sessions, verifications, rateLimits } = schema;
const email = () => randomUUID() + "@example.invalid";
const rejectsCode = (code: string) => (error: unknown) =>
  error instanceof APIError && error.body?.code === code;

test("Better Auth en TEST", async (t) => {
  const env = getTestAuthEnvironment();
  await withTestDatabase(async (client) => {
    const db = drizzle(client, { schema });
    const counts = async () => {
      const result = [];
      for (const table of [users, accounts, sessions, verifications, rateLimits]) {
        result.push(await db.$count(table));
      }
      return result;
    };
    const initial = await counts();
    const address = email();
    const password = " " + randomUUID() + "😀 ";
    const body = {
      email: address.toUpperCase(), password, name: "Ignorado",
      firstName: "Prueba", lastName: "Temporal", isActive: true,
      mustChangePassword: false, emailVerified: true,
    };
    const rollback = new Error("Reversión deliberada de la fixture");
    async function scenario(label: string, run: () => Promise<void>) {
      let passed = false;
      await t.test(label, async () => {
        try {
          await run();
          passed = true;
        } catch (error) {
          const code = error instanceof APIError ? error.statusCode : "";
          throw new Error("Falló " + label + " " + code);
        }
      });
      if (!passed) throw new Error(label);
    }

    try {
      await db.transaction(async (tx) => {
        const { auth, signIn } = createAuthInstances(tx, env);
        await scenario("INT-AUTH-001 inicialización", async () => {
          assert.ok((await auth.$context).adapter);
        });
        await scenario("INT-AUTH-002 registro público bloqueado", async () => {
          await assert.rejects(auth.api.signUpEmail({ body }), rejectsCode("EMAIL_PASSWORD_SIGN_UP_DISABLED"));
          assert.deepEqual(await counts(), initial);
        });
        const profile = { firstName: body.firstName, lastName: body.lastName, email: body.email };
        let userId = "";
        await scenario("INT-AUTH-003 alta privada sin sesión", async () => {
          const created = await provisionUser(tx, profile, password, env);
          userId = uuidSchema.parse(created.id);
          assert.ok(!("token" in created));
          assert.deepEqual(await counts(), [initial[0] + 1, initial[1] + 1, ...initial.slice(2)]);
        });
        const readUser = () => tx.select().from(users).where(eq(users.email, address));
        const readAccount = () => tx.select().from(accounts).where(eq(accounts.userId, userId));
        await scenario("INT-AUTH-004 identidad y cuenta protegidas", async () => {
          const [user] = await readUser();
          assert.equal(user.id, userId);
          assert.equal(user.name, "Prueba Temporal");
          assert.ok(!user.isActive && user.mustChangePassword && !user.emailVerified);
          assert.ok(!user.createdBy && !user.updatedBy && !user.lastLoginAt);
          const [account] = await readAccount();
          uuidSchema.parse(account.id);
          assert.equal(account.accountId, userId);
          assert.equal(account.providerId, "credential");
          for (const extra of [{ createdBy: randomUUID() }, { isActive: true },
            { mustChangePassword: false }, { emailVerified: true }, { name: "Ignorado" }]) {
            const forged = { ...profile, email: email(), ...extra };
            await assert.rejects(provisionUser(tx, forged, password, env), { code: "VALIDATION_ERROR" });
          }
        });
        await scenario("INT-AUTH-005 hash oficial", async () => {
          const [{ password: hash }] = await readAccount();
          assert.ok(hash && hash !== password);
          assert.ok(await verifyPassword({ hash, password }));
          assert.ok(!await verifyPassword({ hash, password: password.trim() }));
        });
        await scenario("INT-AUTH-006 duplicado sin efectos", async () => {
          const before = [await readUser(), await readAccount(), await counts()];
          await assert.rejects(provisionUser(tx, { ...profile, email: address }, randomUUID(), env), { code: "CONFLICT" });
          assert.deepEqual([await readUser(), await readAccount(), await counts()], before);
        });

        // Solo en la transacción de TEST, con la clave definitiva generada para la fixture.
        await tx.update(users).set({ isActive: true, mustChangePassword: false })
          .where(eq(users.id, userId));
        const headers = new Headers();
        await scenario("INT-AUTH-007 inicio válido", async () => {
          const result = await signIn({ email: address, password });
          headers.set("cookie", result.getSetCookie().map(c => c.split(";")[0]).join("; "));
        });
        for (const [label, input] of [
          ["INT-AUTH-008 contraseña incorrecta", { email: address, password: randomUUID() }],
          ["INT-AUTH-009 correo inexistente", { email: email(), password }],
        ] as const) {
          await scenario(label, async () => {
            await assert.rejects(signIn(input), rejectsCode("INVALID_EMAIL_OR_PASSWORD"));
          });
        }
        let sessionId = "";
        await scenario("INT-AUTH-010 sesión persistida", async () => {
          const rows = await tx.select().from(sessions).where(eq(sessions.userId, userId));
          assert.equal(rows.length, 1);
          sessionId = uuidSchema.parse(rows[0].id);
          assert.ok(rows[0].token && rows[0].expiresAt > new Date());
        });
        await scenario("INT-AUTH-011 lectura de sesión", async () => {
          const session = await auth.api.getSession({ headers });
          assert.ok(session?.session.id === sessionId && session.user.id === userId);
        });

        for (const [kind, lengths] of [["ASCII", [14, 15, 128, 129]], ["emoji", [8, 15, 128, 129]]] as const) {
          for (const length of lengths) {
            await scenario(kind + " " + length, async () => {
              const symbols = Array.from(kind === "ASCII" ? randomUUID() : "😀😃😄😁😆😅😂🤣😊😇");
              const key = Array.from({ length }, (_, i) => symbols[i % symbols.length]).join("");
              const input = { ...profile, email: email() };
              if (length < 15 || length > 128) {
                await assert.rejects(provisionUser(tx, input, key, env), { code: "VALIDATION_ERROR" });
                await assert.rejects(auth.api.changePassword({
                  headers, body: { currentPassword: password, newPassword: key },
                }), rejectsCode("INVALID_PASSWORD_LENGTH"));
              } else {
                const created = await provisionUser(tx, input, key, env);
                uuidSchema.parse(created.id);
              }
            });
          }
        }
        await scenario("Rutas alternativas de establecimiento y restablecimiento", async () => {
          const newPassword = "😀".repeat(8);
          await assert.rejects(auth.api.setPassword({ headers, body: { newPassword } }),
            rejectsCode("INVALID_PASSWORD_LENGTH"));
          await assert.rejects(auth.api.resetPassword({ body: { newPassword, token: randomUUID() } }),
            rejectsCode("INVALID_PASSWORD_LENGTH"));
        });
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
    await scenario("INT-AUTH-012 reversión selectiva ante fallo", async () => {
      assert.deepEqual(await counts(), initial);
      assert.equal(await db.$count(users, eq(users.email, address)), 0);
    });
  });
});
