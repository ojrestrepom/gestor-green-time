import assert from "node:assert/strict";
import test from "node:test";
import { DrizzleQueryError } from "drizzle-orm";
import { DatabaseError } from "pg";
import { handleApiError } from "@/server/api/handle-api-error";
import { AppError } from "@/server/errors/app-error";
import { handleDatabaseError } from "@/server/errors/database-error";

function pgError(code: string) {
  const error = new DatabaseError("mensaje-privado", 0, "error");
  error.code = code;
  error.detail = "valor-privado";
  error.constraint = "restriccion-privada";
  return error;
}

for (const [state, code, status] of [
  ["23505", "CONFLICT", 409],
  ["23503", "CONFLICT", 409],
  ["23502", "INTERNAL_SERVER_ERROR", 500],
  ["23514", "INTERNAL_SERVER_ERROR", 500],
  ["40001", "SERVICE_UNAVAILABLE", 503],
  ["40P01", "SERVICE_UNAVAILABLE", 503],
  ["ZZ999", "INTERNAL_SERVER_ERROR", 500],
] as const) {
  test(`pg traduce SQLSTATE ${state} a ${code}`, () => {
    const source = pgError(state);
    const result = handleDatabaseError(source);
    assert.ok(result instanceof AppError);
    assert.equal(result.cause, source);
    assert.equal(result.statusCode, status);
    assert.equal(result.code, code);
    assert.equal(result.details, undefined);
    assert.doesNotMatch(result.message, /privado|privada/);
  });
}

test("Drizzle con varias causas conserva el origen y protege consulta y parámetros", async () => {
  const query = new DrizzleQueryError("SELECT dato_privado", ["parametro-privado"], pgError("23505"));
  const outer = new Error("envoltorio", { cause: query });
  assert.equal(handleDatabaseError(query)?.statusCode, 409);
  assert.equal(handleDatabaseError(outer)?.cause, outer);
  const response = handleApiError(outer);
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), {
    ok: false, error: "La operación entra en conflicto con los datos existentes.", code: "CONFLICT",
  });
});

test("evita ciclos de causas incluso al construir la respuesta", () => {
  const first = new Error();
  first.cause = new Error("segundo", { cause: first });
  assert.equal(handleDatabaseError(first), undefined);
  assert.equal(handleApiError(first).status, 500);
});

test("limita la inspección a ocho causas", () => {
  let error: Error = pgError("23503");
  for (let i = 0; i < 8; i++) error = new Error("nivel", { cause: error });
  assert.equal(handleDatabaseError(error)?.statusCode, 409);
  assert.equal(handleDatabaseError(new Error("otro", { cause: error })), undefined);
});

test("un código aislado, un error ajeno o una consulta sin error pg no acreditan SQLSTATE", () => {
  for (const value of [
    { code: "23505" }, Object.assign(new Error(), { code: "40001" }),
    new Error(), null, new DrizzleQueryError("SELECT 1", [], new Error()),
  ]) {
    assert.equal(handleDatabaseError(value), undefined);
  }
});
