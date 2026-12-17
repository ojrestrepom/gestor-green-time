import assert from "node:assert/strict";
import test from "node:test";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { passwordSchema } from "../../src/validators/common.validation";

test("la política cuenta la entrada antes de la expansión NFKC del proveedor", async () => {
  const short = "ﬃ".repeat(14);
  const valid = "ﬃ".repeat(128);
  assert.ok(!passwordSchema.safeParse(short).success);
  assert.ok(passwordSchema.parse(valid) === valid);
  const hash = await hashPassword(valid);
  assert.ok(await verifyPassword({ hash, password: "ffi".repeat(128) }));
  assert.ok(!passwordSchema.safeParse("ffi".repeat(128)).success);
});

test("una representación equivalente más corta sirve para verificar sin revalidar el mínimo", async () => {
  const original = "e\u0301".repeat(8);
  const equivalent = "é".repeat(8);
  assert.ok(passwordSchema.safeParse(original).success);
  assert.ok(!passwordSchema.safeParse(equivalent).success);
  const hash = await hashPassword(original);
  assert.ok(await verifyPassword({ hash, password: equivalent }));
  assert.ok(!await verifyPassword({ hash, password: equivalent + " " }));
});
