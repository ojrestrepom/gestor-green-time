import assert from "node:assert/strict";
import test from "node:test";
import { ERROR_STATUS } from "@/constants/error.constants";
import { AppError } from "@/server/errors/app-error";

test("AppError conserva Error, nombre, mensaje, estado y código", () => {
  const error = new AppError("Solicitud incorrecta.", ERROR_STATUS.BAD_REQUEST, "BAD_REQUEST");
  assert.ok(error instanceof Error);
  assert.ok(error instanceof AppError);
  assert.equal(error.name, "AppError");
  assert.equal(error.message, "Solicitud incorrecta.");
  assert.equal(error.statusCode, 400);
  assert.equal(error.code, "BAD_REQUEST");
  assert.equal(error.details, undefined);
  assert.equal(error.cause, undefined);
});

test("AppError admite detalles, causa original y códigos futuros", () => {
  const cause = new Error("fallo sintético");
  const details = [{ field: "test", message: "Revise el campo." }];
  const error = new AppError("Ejemplo.", 409, "EXAMPLE_CONFLICT", details, { cause });
  assert.equal(error.code, "EXAMPLE_CONFLICT");
  assert.equal(error.details, details);
  assert.equal(error.cause, cause);
});
