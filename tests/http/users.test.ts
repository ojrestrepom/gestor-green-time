import { prepare } from "./setup";
import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { fixture, password, profile } from "./fixture";
import { PERMISSIONS as P, SYSTEM_ADMIN } from "../../src/constants/permissions";
import { auditLogs, roles, rolePermissions, sessions, userRoles, users } from "../../src/server/db/schema";

test("Administración de usuarios por HTTP en TEST", { timeout: 60000 }, async t => {
  const origin = "https://127.0.0.1:44881";
  const { pool, env } = await prepare(origin);
  try {
    const { POST } = await import("../../src/app/api/users/route");
    const signIn = (await import("../../src/app/api/auth/sign-in/route")).POST;
    const change = (await import("../../src/app/api/auth/change-password/route")).POST;
    await fixture(pool, env, async ({ db, admin, initial, adminId, other, register, roleIds }) => {
      const request = (body: unknown, cookie = "", site = origin) => new Request(origin + "/api/users", {
        method: "POST", headers: { origin: site, cookie, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const login = async (email: string, value: string) => {
        const result = await signIn(request({ email, password: value }));
        assert.equal(result.status, 200);
        const cookie = result.headers.getSetCookie()[0].split(";")[0];
        await register(cookie);
        return cookie;
      };
      const a = await login(admin, initial);
      async function call(body: unknown, expected = 200, cookie = a) {
        const response = await POST(request(body, cookie));
        assert.equal(response.status, expected);
        assert.equal(response.headers.get("Cache-Control"), "no-store");
        return (await response.json()).data;
      }
      const list = { action: "list", search: "", status: "all", roleId: null, page: 1 };
      const [system] = await db.select().from(roles).where(eq(roles.code, SYSTEM_ADMIN.code));
      const input = { ...profile, email: other, roleIds };
      const created = await call({ action: "create", input }, 201);
      const userId = created.userId;
      const temp = created.temporaryPassword;
      const secret = password();
      const target = eq(sessions.userId, userId);
      await t.test("Origen, sesión, consulta filtrada y proyección sin secretos", async () => {
        assert.equal((await POST(request(list, a, "null"))).status, 403);
        await call(list, 401, "");
        const result = await call({ ...list, search: other.toUpperCase(), roleId: roleIds[0] });
        assert.equal(result.pagination.pageSize, 20);
        assert.equal(result.pagination.totalItems, 1);
        assert.equal(result.items[0].id, userId);
        assert.ok(!JSON.stringify(result).includes(temp));
        assert.equal((await call({ ...list, search: "%" })).items.length, 0);
      });

      await t.test("La página de 20 usuarios no duplica nombres coincidentes", async () => {
        const rows = Array.from({ length: 21 }, () => ({
          id: randomUUID(), email: randomUUID() + "@example.invalid",
          firstName: "Página", lastName: "TEST", name: "Página TEST",
        }));
        try {
          await db.insert(users).values(rows);
          const filter = { ...list, search: "Página", status: "inactive" };
          const first = await call(filter);
          const second = await call({ ...filter, page: 2 });
          assert.equal(first.items.length, 20);
          assert.equal(second.items.length, 1);
          assert.equal(first.pagination.totalPages, 2);
          assert.equal(new Set([...first.items, ...second.items].map(row => row.id)).size, 21);
        } finally {
          await db.delete(users).where(inArray(users.id, rows.map(row => row.id)));
        }
      });
      const b = await login(other, temp);
      await call(list, 403, b);
      assert.equal((await change(request({ currentPassword: temp, newPassword: secret }, b))).status, 200);
      const ordinary = await login(other, secret);
      await t.test("Edición estricta, unicidad y auditoría", async () => {
        const update = { action: "update", userId, input: { ...profile, firstName: "Rosa", email: other.toUpperCase() } };
        await call(update, 403, ordinary);
        await call({ ...update, input: { ...update.input, isActive: false } }, 400);
        await call({ ...update, input: { ...update.input, email: admin } }, 409);
        await call(update);
        const result = await call({ ...list, search: "rosa" });
        assert.equal(result.items[0].email, other);
        assert.equal(await db.$count(auditLogs, eq(auditLogs.action, "users.updated")), 1);
      });
      await t.test("No permite autoescalamiento ni eliminar al último administrador", async () => {
        await db.insert(rolePermissions).values({ roleId: roleIds[0], permissionCode: P.USERS_ASSIGN_ROLES });
        await call({ action: "roles", userId, roleIds: [system.id] }, 403, ordinary);
        const before = await db.$count(auditLogs);
        await call({ action: "status", userId: adminId, active: false }, 409);
        await call({ action: "roles", userId: adminId, roleIds: [] }, 409);
        assert.equal(await db.$count(auditLogs), before);
        assert.equal(await db.$count(userRoles, eq(userRoles.roleId, system.id)), 1);
      });
      await t.test("Revocación, baja, reactivación y restablecimiento confirmado", async () => {
        await call({ action: "revoke", userId });
        await call(list, 401, ordinary);
        await login(other, secret);
        await call({ action: "status", userId, active: false });
        assert.equal(await db.$count(sessions, target), 0);
        assert.equal((await call({ ...list, status: "inactive" })).items[0].id, userId);
        await call({ action: "status", userId, active: true });
        const reset = await call({ action: "reset", userId });
        assert.ok(reset.temporaryPassword && reset.temporaryPassword !== temp);
        const restricted = await login(other, reset.temporaryPassword);
        assert.equal((await change(request({
          currentPassword: reset.temporaryPassword, newPassword: secret,
        }, restricted))).status, 200);
        const events = await db.select().from(auditLogs).where(eq(auditLogs.entityId, userId));
        assert.ok(!JSON.stringify(events).includes(reset.temporaryPassword));
        assert.equal(events.filter(row => row.action === "users.sessions-revoked").length, 2);
      });
      await t.test("Dos bajas concurrentes no pueden dejar el sistema sin administrador", async () => {
        await call({ action: "roles", userId, roleIds: [system.id] });
        const second = await login(other, secret);
        const replies = await Promise.all([POST(request({ action: "status", userId, active: false }, second)),
          POST(request({ action: "status", userId: adminId, active: false }, a))]);
        assert.deepEqual(replies.map(r => r.status).sort(), [200, 409]);
        assert.equal(await db.$count(users, eq(users.isActive, true)), 1);
      });
    });
  } finally {
    await pool.end();
  }
});
