import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getTableName } from "drizzle-orm";
import * as tables from "../../src/server/db/schema";
import { parseLocalConfig } from "../../scripts/lib/local-db";
import { checkProduction, connection, grants, owner, productionRoot, runtime, storageLocation,
  targetOf, verifyIdentity } from "../../src/server/deployment";

const url = "postgresql://green_time_prod_app:synthetic@127.0.0.1:5432/green_time";
const dev = "postgresql://green_time_app:synthetic@localhost:5432/green_time_dev";
const prod = { GREEN_TIME_ENV: "PROD", NODE_ENV: "production", BETTER_AUTH_URL: "https://gestor.example.invalid",
  BETTER_AUTH_SECRET: "0123456789abcdefghijklmnopqrstuvwxyz", GREEN_TIME_STORAGE_ROOT: productionRoot };

test("El modo de Next no selecciona PROD y los indicadores de TEST no se mezclan", () => {
  assert.equal(targetOf({ NODE_ENV: "production" }), "DEV");
  assert.equal(targetOf({ NODE_ENV: "production", GREEN_TIME_HTTP_TEST: "1" }), "TEST");
  assert.equal(targetOf({ NODE_TEST_CONTEXT: "child" }), "TEST");
  assert.equal(targetOf(prod), "PROD");
  checkProduction(prod);
  for (const patch of [{ NODE_ENV: "development" }, { GREEN_TIME_ENV: "prod" }, { NODE_TEST_CONTEXT: "child" },
    { GREEN_TIME_HTTP_TEST: "1" }, { GREEN_TIME_STORAGE_ROOT: "" }, { BETTER_AUTH_URL: "http://localhost" },
    { BETTER_AUTH_URL: "https://user@localhost" }, { BETTER_AUTH_SECRETS: "other" }]) {
    assert.throws(() => checkProduction({ ...prod, ...patch }));
  }
});

test("Los destinos y las cuentas de ejecución y mantenimiento son excluyentes", () => {
  const admin = url.replace(runtime, owner);
  assert.equal(connection(url, "PROD").user, runtime);
  assert.equal(connection(admin, "PROD", true).user, owner);
  assert.equal(connection(dev, "DEV").database, "green_time_dev");
  const testUrl = dev.replace("green_time_app", "green_time_test_app").replace("green_time_dev", "green_time_test");
  assert.equal(connection(testUrl, "TEST").user, "green_time_test_app");
  assert.throws(() => connection(dev, "TEST"));
  assert.throws(() => connection(testUrl, "DEV"));
  assert.equal(storageLocation("PROD", productionRoot), productionRoot);
  assert.equal(storageLocation("TEST", "C:/synthetic"), "TEST");
  assert.equal(storageLocation("DEV", "C:/synthetic"), "DEV");
  for (const key of ["DEV", "TEST"] as const) {
    assert.throws(() => parseLocalConfig(key, "DATABASE_URL=" + url));
    assert.throws(() => connection(url, key));
    assert.throws(() => storageLocation(key, productionRoot));
  }
  for (const bad of [dev, admin, url + "?options=x", url.replace("5432", "5433"), url.replace("127.0.0.1", "localhost")]) {
    assert.throws(() => connection(bad, "PROD"));
  }
  assert.throws(() => connection(url, "PROD", true));
  assert.throws(() => storageLocation("PROD", productionRoot + "\\TEST"));
  const row = { database: "green_time", username: runtime, session_user: runtime, schema: "public",
    search_path: "public", local: true, ipv4: true, safe: true, owns: false };
  verifyIdentity("PROD", row);
  for (const patch of [{ session_user: owner }, { safe: false }, { owns: true }, { ipv4: false },
    { search_path: "other" }, { database: "green_time_test" }]) {
    assert.throws(() => verifyIdentity("PROD", { ...row, ...patch }));
  }
});

test("La matriz SQL cubre las tablas existentes y deja la auditoría sin edición ni borrado", () => {
  const names = Object.values(tables).map(t => getTableName(t)).sort();
  assert.deepEqual(Object.keys(grants).sort(), names);
  const sql = readFileSync("deploy/grants.sql", "utf8");
  const actual: Record<string, string> = {};
  for (const match of sql.matchAll(/GRANT (SELECT[^;]*?) ON ([\w,\s]+?) TO green_time_prod_app;/g)) {
    for (const table of match[2].split(/,\s*/)) actual[table] = match[1].split(", ").map(p => p[0].toLowerCase()).join("");
  }
  assert.deepEqual(actual, grants);
  assert.equal(grants.audit_logs, "si");
  assert.equal(grants.permissions, "s");
  for (const table of ["movements", "movement_units", "movement_costs", "initializations", "valuation_events"]) {
    assert.equal(grants["inventory_" + table], "si");
  }
  assert.match(sql, /GRANT USAGE ON SEQUENCE product_code_seq, inventory_ini_seq, inventory_aju_seq, inventory_tra_seq TO green_time_prod_app;/);
  assert.doesNotMatch(sql, /GRANT [^;]*(UPDATE|SELECT|ALL) ON SEQUENCE/i);
});
