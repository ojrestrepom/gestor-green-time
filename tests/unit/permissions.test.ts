import assert from "node:assert/strict";
import test from "node:test";
import { Client } from "pg";
import {
  ESSENTIAL_ADMIN_PERMISSIONS, inventoryAccess, isPermissionCode, permissionCatalog, PERMISSIONS, SYSTEM_ADMIN,
} from "../../src/constants/permissions";
import { parseLocalConfig, withLocalDatabase } from "../../scripts/lib/local-db";

test("catálogo único, completo y coherente con las referencias", () => {
  assert.equal(permissionCatalog.length, 36);
  assert.equal(new Set(Object.values(PERMISSIONS)).size, 36);
  assert.deepEqual(Object.values(PERMISSIONS), permissionCatalog.map(p => p.code));
  for (const p of permissionCatalog) {
    assert.match(p.code, /^(users|roles|permissions|catalogs|products|inventory)\.[a-z]+(?:-[a-z]+)*$/);
    assert.equal(p.module, p.code.split(".")[0]);
    assert.ok(p.name.trim() && p.description.trim() && isPermissionCode(p.code));
    const key = p.code.toUpperCase().replace(/[.-]/g, "_");
    assert.equal(PERMISSIONS[key as keyof typeof PERMISSIONS], p.code);
  }
  for (const value of [null, "", "USERS.CREATE", "users.delete", "users.read ", "constructor"]) {
    assert.equal(isPermissionCode(value), false);
  }
});

test("INV-94 separa lectura, preparación, confirmación y costos", () => {
  const rows = Object.values(inventoryAccess);
  assert.equal(rows.length, 10);
  assert.deepEqual(rows.map(row => row.at(-1)), permissionCatalog.filter(p => p.module === "inventory").map(p => p.code));
  for (const row of rows) {
    assert.equal(row[0], "inventory.read");
    if (row !== inventoryAccess.manageCosts) assert.equal(row.length, row === inventoryAccess.read ? 1 : 2);
  }
  assert.deepEqual(inventoryAccess.manageCosts, ["inventory.read", "inventory.read-costs", "inventory.manage-costs"]);
});

test("rol protegido y diez capacidades esenciales reconocidas", () => {
  assert.deepEqual(SYSTEM_ADMIN, {
    code: "SYSTEM_ADMIN", name: "Administrador del sistema",
    description: "Rol protegido con todos los permisos reconocidos por Green Time.",
    isActive: true, isSystem: true,
  });
  assert.equal(ESSENTIAL_ADMIN_PERMISSIONS.length, 10);
  assert.equal(new Set(ESSENTIAL_ADMIN_PERMISSIONS).size, 10);
  assert.ok(ESSENTIAL_ADMIN_PERMISSIONS.every(isPermissionCode));
  assert.deepEqual([...ESSENTIAL_ADMIN_PERMISSIONS], Object.values(PERMISSIONS).filter(code =>
    !code.startsWith("inventory.") && !code.startsWith("products.") && !code.startsWith("catalogs.") && !["users.update", "users.revoke-sessions", "roles.update"].includes(code)));
});

const valid = "DATABASE_URL=postgresql://green_time_app:synthetic@localhost:5432/green_time_dev";
const identity = {
  database: "green_time_dev", username: "green_time_app", session_user: "green_time_app",
  schema: "public", search_path: "public", version: "18.3",
};

test("DEV rechaza destinos y parámetros incompatibles antes de conectar", async t => {
  const connect = t.mock.method(Client.prototype, "connect", async () => { throw Error(); });
  assert.equal(parseLocalConfig("DEV", valid).database, identity.database);
  for (const contents of [
    "", "DATABASE_URL=synthetic", valid.replace("postgresql", "http"),
    valid.replace("_dev", "_test"), valid.replace("_dev", ""), valid.replace("_app", "_test_app"),
    valid.replace("localhost", "example.invalid"), valid.replace("5432", "5433"),
    valid + "?host=example.invalid", valid.replace("synthetic", ""),
  ]) {
    await assert.rejects(withLocalDatabase("DEV", async () => assert.fail(), contents),
      { message: "DATABASE_URL ausente o no autorizada en .env.local." });
  }
  assert.equal(connect.mock.callCount(), 0);
});

test("DEV verifica la misma conexión, impide escrituras y cierra ante errores", async t => {
  let row = identity;
  let writes = 0;
  let sameConnection = false;
  t.mock.method(Client.prototype, "connect", async () => {});
  const query = t.mock.method(Client.prototype, "query", async () => ({ rows: [row] }));
  const close = t.mock.method(Client.prototype, "end", async () => {});
  const run = () => withLocalDatabase("DEV", async client => {
    writes++;
    sameConnection = client === query.mock.calls.at(-1)?.this;
    throw Error(valid);
  }, valid);
  const keys = ["database", "username", "session_user", "schema", "search_path"];
  for (const key of keys) {
    row = { ...identity, [key]: "synthetic" };
    await assert.rejects(run(), { message: "No se pudo verificar la identidad o el search_path de DEV." });
  }
  assert.equal(writes, 0);
  row = identity;
  await assert.rejects(run(), { message: "Falló la operación protegida en DEV." });
  assert.equal(writes, 1);
  assert.ok(sameConnection);
  assert.equal(close.mock.callCount(), keys.length + 1);
});
