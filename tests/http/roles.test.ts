import { prepare } from "./setup";
import assert from "node:assert/strict";
import test from "node:test";
import { eq } from "drizzle-orm";
import { fixture } from "./fixture";
import { PERMISSIONS as P, SYSTEM_ADMIN, permissionCatalog } from "../../src/constants/permissions";
import { auditLogs, roles, userRoles } from "../../src/server/db/schema";

test("Administración de roles por HTTP en TEST", { timeout: 60000 }, async () => {
  const origin = "https://127.0.0.1:44881";
  const { pool, env } = await prepare(origin);
  try {
    const { POST } = await import("../../src/app/api/roles/route");
    const signIn = (await import("../../src/app/api/auth/sign-in/route")).POST;
    await fixture(pool, env, async ({ db, admin, initial, adminId, register, roleIds }) => {
      const request = (body: unknown, cookie = "", site = origin) => new Request(origin + "/api/roles", {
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
      const list = { action: "list", search: "", status: "all", page: 1 };
      const [system] = await db.select().from(roles).where(eq(roles.code, SYSTEM_ADMIN.code));
      const all = permissionCatalog.map(p => p.code);
      const profile = { name: "Consulta", description: null };
      const create = { action: "create", ...profile, code: "CONSULTA", permissionCodes: [P.USERS_READ] };
      await call(list, 401, "");
      await call({ ...create, permissionCodes: ["unknown"] }, 400);
      await call({ ...create, code: SYSTEM_ADMIN.code }, 409);
      for (const change of [
        { action: "status", active: false }, { action: "permissions", permissionCodes: [] },
        { action: "update", ...profile },
      ]) await call({ ...change, roleId: system.id }, 409);
      const { roleId } = await call(create, 201);
      await call(create, 409);
      await call({ action: "update", roleId, ...profile, name: "Lectura" });
      await call({ action: "status", roleId, active: false });
      const result = await call({ ...list, search: "lect", status: "inactive" });
      assert.equal(result.catalog.length, all.length);
      assert.equal(result.pagination.totalItems, 1);
      assert.deepEqual(result.items[0].permissionCodes, [P.USERS_READ]);
      await call({ action: "status", roleId, active: true });
      assert.equal(await db.$count(auditLogs, eq(auditLogs.entityId, roleId)), 5);

      // Dos roles configurables sostienen al único administrador de TEST.
      const grants = (id: string, permissionCodes: string[]) => ({ action: "permissions", roleId: id, permissionCodes });
      for (const id of roleIds) await call(grants(id, all));
      await db.delete(userRoles).where(eq(userRoles.userId, adminId));
      await db.insert(userRoles).values(roleIds.map(id => ({ userId: adminId, roleId: id })));
      const results = await Promise.all(roleIds.map(id => POST(request({ action: "status", roleId: id, active: false }, a))));
      assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
      const active = roleIds[results.findIndex(r => r.status === 409)];
      await call(grants(active, []), 409);
      assert.equal(await db.$count(auditLogs, eq(auditLogs.entityId, active)), 1);
      await call(grants(active, all.filter(code => code !== P.USERS_UPDATE)));
      await call(grants(active, all), 403);
      await call({ ...create, code: "EXCESO", permissionCodes: [P.USERS_UPDATE] }, 403);
      assert.equal(await db.$count(roles, eq(roles.code, "EXCESO")), 0);
    });
  } finally {
    await pool.end();
  }
});
