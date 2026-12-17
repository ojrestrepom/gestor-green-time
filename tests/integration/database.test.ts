import assert from "node:assert/strict";
import test from "node:test";
import { withTestDatabase } from "../../scripts/lib/test-db";

test("TEST verifica la sesión PostgreSQL y cierra el cliente", async () => {
  let closed = false;
  const identity = await withTestDatabase(async (client, row) => {
    client.once("end", () => { closed = true; });
    return row;
  });
  assert.equal(identity.database, "green_time_test");
  assert.equal(identity.username, "green_time_test_app");
  assert.equal(identity.session_user, "green_time_test_app");
  assert.equal(identity.schema, "public");
  assert.equal(identity.search_path, "public");
  assert.ok(identity.version);
  assert.ok(closed);
});
