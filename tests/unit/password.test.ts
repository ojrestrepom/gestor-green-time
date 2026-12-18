import assert from "node:assert/strict";
import test from "node:test";
import { handleValidationError } from "../../src/server/errors/validation-error";
import { changePasswordSchema, resetPasswordSchema } from "../../src/validators/password.validation";

const input = { currentPassword: " é ", newPassword: " Ａ!😀".repeat(4) + " " };

test("cambio personal conserva la entrada y exige ambos campos", () => {
  assert.deepEqual(changePasswordSchema.parse(input), input);
  for (const key of Object.keys(input)) {
    for (const value of [undefined, null, 1, ""]) {
      assert.ok(!changePasswordSchema.safeParse({ ...input, [key]: value }).success);
    }
  }
});

test("el cambio rechaza identidad, estado, roles, confirmación y auditoría del cliente", () => {
  for (const key of ["userId", "sessionId", "actorId", "mustChangePassword", "temporaryPasswordExpiresAt",
    "roleIds", "updatedBy", "updatedAt", "createdBy", "confirmPassword", "extra"]) {
    assert.ok(!changePasswordSchema.safeParse({ ...input, [key]: true }).success);
  }
});

test("el límite defensivo actual y la política de establecimiento son distintos", () => {
  for (const n of [1, 14, 15, 128, 129, 256, 257]) {
    for (const char of ["x", "😀"]) {
      const value = char.repeat(n);
      assert.equal(changePasswordSchema.safeParse({ ...input, currentPassword: value }).success, value.length <= 256);
      assert.equal(changePasswordSchema.safeParse({ ...input, newPassword: value }).success, n >= 15 && n <= 128);
    }
  }
});

test("los errores públicos omiten valores sensibles", () => {
  const bad = { currentPassword: "sensible".repeat(40), newPassword: "privada" };
  const parsed = changePasswordSchema.safeParse(bad);
  assert.ok(!parsed.success);
  const error = handleValidationError(parsed.error);
  assert.equal(error.statusCode, 400);
  for (const value of Object.values(bad)) assert.ok(!JSON.stringify(error).includes(value));
});

test("el restablecimiento exige y normaliza un UUID", () => {
  const userId = "abcdef01-1234-4123-8123-123456789abc";
  assert.deepEqual(resetPasswordSchema.parse({ userId: userId.toUpperCase() }), { userId });
  for (const value of [{}, null, { userId: 1 }, { userId: "inválido" }]) {
    assert.ok(!resetPasswordSchema.safeParse(value).success);
  }
});

test("el administrador no elige la temporal, la duración, el actor ni el estado", () => {
  for (const key of ["actorId", "sessionId", "password", "temporaryPassword", "temporaryPasswordExpiresAt",
    "mustChangePassword", "isActive", "roleIds", "createdBy", "updatedBy", "updatedAt", "extra"]) {
    const result = resetPasswordSchema.safeParse({
      userId: "abcdef01-1234-4123-8123-123456789abc", [key]: "dato-reservado",
    });
    assert.ok(!result.success);
    const error = handleValidationError(result.error);
    assert.equal(error.statusCode, 400);
    assert.ok(!JSON.stringify(error).includes("dato-reservado"));
  }
});
