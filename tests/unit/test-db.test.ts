import assert from "node:assert/strict";
import test from "node:test";
import { parseTestConfig, verifyTestIdentity } from "../../scripts/lib/test-db";

const valid = "DATABASE_URL=postgresql://green_time_test_app:synthetic%40pass@localhost:5432/green_time_test";
const identity = {
  database: "green_time_test", username: "green_time_test_app",
  session_user: "green_time_test_app", schema: "public",
  search_path: "public", version: "18.3",
};

test("acepta la configuración local explícita y la identidad de TEST", () => {
  const config = parseTestConfig(valid);
  assert.equal(config.database, identity.database);
  assert.equal(config.user, identity.username);
  assert.equal(config.password, "synthetic@pass");
  verifyTestIdentity(identity);
});

for (const [label, input] of Object.entries({
  "base DEV": valid.replace("/green_time_test", "/green_time_dev"),
  "base anterior": valid.replace("/green_time_test", "/green_time"),
  usuario: valid.replace("green_time_test_app", "green_time_app"),
  servidor: valid.replace("localhost", "example.invalid"),
  puerto: valid.replace("5432", "5433"),
  protocolo: valid.replace("postgresql", "http"),
  parámetros: valid + "?database=green_time_dev",
  contraseña: valid.replace("synthetic%40pass", ""),
  codificación: valid.replace("%40", "%GG"),
  formato: "DATABASE_URL=synthetic",
  ausencia: "",
})) {
  test(`rechaza ${label} sin filtrar entradas`, () => {
    assert.throws(() => parseTestConfig(input), {
      message: "DATABASE_URL ausente o no autorizada en .env.test.local.",
    });
  });
}

for (const key of ["database", "username", "session_user", "schema", "search_path"]) {
  test(`bloquea discrepancia en ${key}`, () => {
    assert.throws(() => verifyTestIdentity({ ...identity, [key]: "synthetic" }), {
      message: "Identidad o search_path de TEST no autorizados.",
    });
  });
}
