import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { getTestAuthEnvironment, withTestDatabase } from "../../scripts/lib/test-db";
import {
  ESSENTIAL_ADMIN_PERMISSIONS as essential, PERMISSIONS, type PermissionCode,
} from "../../src/constants/permissions";
import { createAuthInstances, provisionUser } from "../../src/server/auth/auth.config";
import {
  createAuthorization, getEffectivePermissions, hasEssentialAdminPermissions,
} from "../../src/server/auth/authorization.service";
import { getSessionAccess } from "../../src/server/auth/session";
import { revokeSession } from "../../src/server/auth/session.service";
import * as schema from "../../src/server/db/schema";
import { AppError } from "../../src/server/errors/app-error";
import { syncPermissions } from "../../src/server/services/permission.service";

const { users, sessions, permissions, roles, userRoles, rolePermissions } = schema;
const { USERS_READ: read, USERS_UPDATE: update, USERS_CREATE: create } = PERMISSIONS;
const obsolete = "legacy." + randomUUID();
const forbidden = { name: "AppError", statusCode: 403, code: "FORBIDDEN" };
const unauthorized = { name: "AppError", statusCode: 401, code: "UNAUTHORIZED" };

test("RBAC con sesiones y asignaciones reales en TEST", async t => {
  const rollback = new Error("Fin de fixture");
  async function check(label: string, run: () => Promise<void>) {
    let passed = false;
    await t.test(label, async () => {
      try {
        await run();
        passed = true;
      } catch (error) {
        const code = error instanceof AppError ? error.code : "";
        throw new Error("Falló " + label + " " + code);
      }
    });
    if (!passed) throw new Error(label);
  }

  await withTestDatabase(async client => {
    const db = drizzle(client, { schema });
    try {
      await db.transaction(async tx => {
        const admin = (await syncPermissions(tx)).role.id;
        const env = getTestAuthEnvironment();
        const { auth, signIn } = createAuthInstances(tx, env);
        const resolve = (id: string) => getEffectivePermissions(tx, id);
        const guards = (headers: Headers) =>
          createAuthorization(() => getSessionAccess(tx, auth, headers), resolve);

        async function identity() {
          const login = { email: randomUUID() + "@example.invalid", password: randomUUID() };
          const user = await provisionUser(tx, {
            email: login.email, firstName: "Prueba", lastName: "RBAC",
          }, login.password, env);
          await tx.update(users).set({ isActive: true, mustChangePassword: false })
            .where(eq(users.id, user.id));
          const cookies = (await signIn(login)).getSetCookie().map(c => c.split(";")[0]).join("; ");
          const headers = new Headers({ cookie: cookies });
          return { id: user.id, headers, ...guards(headers) };
        }
        const actor = await identity();
        const other = await identity();
        const [left, right, empty] = await tx.insert(roles).values(
          ["A", "B", "C"].map(name => ({ name, code: randomUUID(), isActive: true, isSystem: false })),
        ).returning();
        const grant = (roleId: string, codes: readonly string[]) => tx.insert(rolePermissions)
          .values(codes.map(permissionCode => ({ roleId, permissionCode })));
        const remove = (roleId: string, code: string) => tx.delete(rolePermissions)
          .where(and(eq(rolePermissions.roleId, roleId), eq(rolePermissions.permissionCode, code)));
        const assign = (userId: string, roleId: string) => tx.insert(userRoles).values({ userId, roleId });
        const active = (roleId: string, isActive: boolean) => tx.update(roles)
          .set({ isActive }).where(eq(roles.id, roleId));

        await tx.insert(permissions).values({ code: obsolete, name: "Retirado", module: "legacy" });
        await assign(other.id, admin);
        await grant(admin, [obsolete]);
        await check("sin roles, rol vacío y aislamiento entre identidades", async () => {
          assert.deepEqual(await resolve(actor.id), []);
          await assign(actor.id, empty.id);
          assert.deepEqual((await actor.requireAuthenticatedUser()).permissions, []);
          await assert.rejects(actor.requirePermission(read), forbidden);
          assert.equal((await resolve(other.id)).length, 13);
        });

        await grant(left.id, [...essential.slice(0, 5), obsolete]);
        await grant(right.id, [read, ...essential.slice(5)]);
        await assign(actor.id, left.id);
        await check("unión ordenada, sin duplicados, roles inactivos ni obsoletos", async () => {
          const partial = [...essential.slice(0, 5)].sort();
          assert.deepEqual(await resolve(actor.id), partial);
          await assign(actor.id, right.id);
          await active(right.id, false);
          assert.deepEqual(await resolve(actor.id), partial);
          await active(right.id, true);
          const effective = await resolve(actor.id);
          assert.deepEqual(effective, [...essential].sort());
          assert.ok(hasEssentialAdminPermissions(effective));
        });

        const initial = await actor.requirePermission(create);
        await check("actor mínimo y requisitos individuales, conjuntos y alternativos", async () => {
          assert.deepEqual(initial, {
            userId: actor.id, sessionId: initial.sessionId, permissions: [...essential].sort(),
          });
          assert.equal((await actor.requireAllPermissions([read, create, read])).sessionId, initial.sessionId);
          assert.equal((await actor.requireAnyPermission([update, create])).userId, actor.id);
          await assert.rejects(actor.requirePermission(update), forbidden);
          await assert.rejects(actor.requireAllPermissions([read, update]), forbidden);
          await assert.rejects(actor.requireAnyPermission([update, PERMISSIONS.ROLES_UPDATE]), forbidden);
        });
        await check("misma sesión ante cambios en las tres relaciones", async () => {
          const allowed = async () => assert.equal((await actor.requirePermission(create)).sessionId, initial.sessionId);
          const denied = () => assert.rejects(actor.requirePermission(create), forbidden);
          await remove(left.id, create);
          await denied();
          await grant(left.id, [create]);
          await allowed();
          await active(left.id, false);
          await denied();
          await active(left.id, true);
          await allowed();
          await tx.delete(userRoles).where(and(eq(userRoles.userId, actor.id), eq(userRoles.roleId, left.id)));
          await denied();
          await assign(actor.id, left.id);
          await allowed();
        });
        const system = await other.requireAllPermissions(Object.values(PERMISSIONS));
        await check("SYSTEM_ADMIN depende de sus concesiones actuales sin reparación", async () => {
          assert.deepEqual(system.permissions, Object.values(PERMISSIONS).sort());
          await assert.rejects(other.requirePermission(obsolete as PermissionCode), TypeError);
          await assert.rejects(other.requireAnyPermission([read, obsolete as PermissionCode]), TypeError);
          await remove(admin, update);
          await assert.rejects(other.requirePermission(update), forbidden);
          assert.equal((await resolve(other.id)).length, 12);
          await active(admin, false);
          await assert.rejects(other.requirePermission(read), forbidden);
          assert.deepEqual(await resolve(other.id), []);
          await active(admin, true);
          await other.requirePermission(read);
        });
        await check("inactividad, temporal vigente y temporal vencida restringen al administrador", async () => {
          const state = (fields: Partial<typeof users.$inferInsert>) =>
            tx.update(users).set(fields).where(eq(users.id, other.id));
          await state({ isActive: false });
          await assert.rejects(other.requirePermission(read), forbidden);
          await state({ isActive: true, mustChangePassword: true,
            temporaryPasswordExpiresAt: new Date(Date.now() + 60000) });
          assert.equal((await getSessionAccess(tx, auth, other.headers)).status, "PASSWORD_CHANGE_REQUIRED");
          await assert.rejects(other.requireAuthenticatedUser(), forbidden);
          await state({ temporaryPasswordExpiresAt: new Date(0) });
          assert.equal((await getSessionAccess(tx, auth, other.headers)).status, "DENIED");
          await assert.rejects(other.requirePermission(read), forbidden);
          await state({ mustChangePassword: false, temporaryPasswordExpiresAt: null });
          await other.requirePermission(read);
        });
        await check("sesiones ausentes, inválidas, revocadas o vencidas", async () => {
          await assert.rejects(guards(new Headers()).requirePermission(read), unauthorized);
          const invalid = new Headers({ cookie: other.headers.get("cookie") + "invalid" });
          await assert.rejects(guards(invalid).requirePermission(read), unauthorized);
          await revokeSession(tx, initial.sessionId);
          await assert.rejects(actor.requirePermission(read), unauthorized);
          await tx.update(sessions).set({ expiresAt: new Date(0) }).where(eq(sessions.id, system.sessionId));
          await assert.rejects(other.requirePermission(read), unauthorized);
        });
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
  });
});
