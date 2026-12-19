import "./setup";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { permissionCatalog } from "../../src/constants/permissions";
import * as schema from "../../src/server/db/schema";
import { roleCommandSchema } from "../../src/validators/role.validation";
import { userCommandSchema } from "../../src/validators/user.validation";
import { counterKey, roleRequestLimit, userRequestLimit } from "../../src/server/auth/rate-limit";
import { syncPermissions } from "../../src/server/services/permission.service";
import { bootstrapAdmin } from "../../src/server/services/bootstrap.service";
import { createUserWithDatabase } from "../../src/server/services/user.service";
import { resetPasswordWithDatabase } from "../../src/server/services/password.service";

const { users, accounts, sessions, roles, userRoles, permissions, rolePermissions, auditLogs, rateLimits } = schema;
export const password = () => " 😀" + randomUUID() + " ";
export const codes = permissionCatalog.map(p => p.code);
export const profile = { firstName: "Ana", lastName: "Díaz" };

export async function fixture(pool: Pool, env: NodeJS.Dict<string>, run: (data: {
  db: import("../../src/server/auth/session").SessionDb;
  admin: string; adminId: string; initial: string; other: string; missing: string;
  register: (cookie: string) => Promise<void>;
  create: (cookie: string) => ReturnType<typeof createUserWithDatabase>;
  reset: (cookie: string, userId: string) => ReturnType<typeof resetPasswordWithDatabase>;
  roleIds: string[]; obsolete: string;
}) => Promise<void>) {
  const db = drizzle(pool, { schema });
  const empty = async () => {
    for (const table of Object.values(schema)) assert.equal(await db.$count(table), 0);
  };
  await empty();
  const [admin, other, missing] = Array.from({ length: 3 }, () => randomUUID() + "@example.invalid");
  const initial = password();
  const obsolete = randomUUID();
  const roleIds = [randomUUID(), randomUUID()];
  const owned = new Set(["sign-in", "change-password", "session", "sign-out"].map(op =>
    counterKey(env, op as Parameters<typeof counterKey>[1], "global")));
  owned.add(counterKey(env, "sign-out", "reserve"));
  for (const option of roleCommandSchema.options) owned.add(roleRequestLimit(env, option.shape.action.value).key);
  for (const option of userCommandSchema.options) owned.add(userRequestLimit(env, option.shape.action.value).key);
  for (const email of [admin, other, missing]) owned.add(counterKey(env, "sign-in", "account", email));
  const register = async (cookie: string) => {
    const { readSignedToken } = await import("../../src/server/auth/auth");
    const token = await readSignedToken(new Headers({ cookie }));
    assert.ok(token);
    owned.add(counterKey(env, "sign-out", "session", token));
  };
  const cleanupRoles: string[] = [...roleIds];
  try {
    cleanupRoles.push((await syncPermissions(db)).role.id);
    const { userId: adminId } = await bootstrapAdmin(db, env, "TEST", { ...profile, email: admin, password: initial });
    await db.insert(roles).values(roleIds.map(id => ({ id, name: "TEST", code: id, isSystem: false, isActive: true })));
    await db.insert(rolePermissions).values(roleIds.map((roleId, i) => ({ roleId, permissionCode: codes[i] })));
    const create = (cookie: string) => createUserWithDatabase(db, env, new Headers({ cookie }),
      { ...profile, email: other, roleIds });
    const reset = (cookie: string, userId: string) =>
      resetPasswordWithDatabase(db, env, new Headers({ cookie }), { userId });
    await run({ db, admin, adminId, initial, other, missing, register, create, reset, roleIds, obsolete });
  } finally {
    await db.transaction(async tx => {
      const ids = (await tx.select({ id: users.id }).from(users).where(inArray(users.email, [admin, other]))).map(r => r.id);
      for (const id of ids) owned.add(counterKey(env, "change-password", "user", id));
      await tx.delete(rateLimits).where(inArray(rateLimits.key, [...owned]));
      const created = await tx.select({ id: roles.id }).from(roles).where(inArray(roles.createdBy, ids));
      cleanupRoles.push(...created.map(row => row.id));
      await tx.delete(auditLogs).where(inArray(auditLogs.entityId, [...ids, ...cleanupRoles]));
      await tx.delete(userRoles).where(inArray(userRoles.userId, ids));
      await tx.delete(sessions).where(inArray(sessions.userId, ids));
      await tx.delete(accounts).where(inArray(accounts.userId, ids));
      await tx.delete(rolePermissions).where(inArray(rolePermissions.roleId, cleanupRoles));
      await tx.delete(roles).where(inArray(roles.id, cleanupRoles));
      await tx.delete(users).where(eq(users.email, other));
      await tx.delete(users).where(eq(users.email, admin));
      await tx.delete(permissions).where(inArray(permissions.code, [...codes, obsolete]));
    });
    await empty();
  }
}
