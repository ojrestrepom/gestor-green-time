import assert from "node:assert/strict";
import test from "node:test";
import { provisionUserSchema } from "../../src/validators/user.validation";

const identity = { firstName: " Ana ", lastName: " López ", email: " ANA@EXAMPLE.INVALID " };

test("normaliza el perfil y deriva el nombre sin exigir los opcionales", () => {
  assert.deepEqual(provisionUserSchema.parse(identity), {
    firstName: "Ana", lastName: "López", name: "Ana López", email: "ana@example.invalid",
  });
  const result = provisionUserSchema.parse({ ...identity, phone: " 00123 ", jobTitle: " Técnica " });
  assert.equal(result.phone, "00123");
  assert.equal(result.jobTitle, "Técnica");
});

test("exige nombres, apellidos y correo válido", () => {
  for (const key of Object.keys(identity)) {
    for (const value of [undefined, null, "  "]) {
      assert.ok(!provisionUserSchema.safeParse({ ...identity, [key]: value }).success);
    }
  }
  assert.ok(!provisionUserSchema.safeParse({ ...identity, email: "inválido" }).success);
});

test("respeta los máximos del perfil y el correo", () => {
  for (const [key, max] of Object.entries({ firstName: 100, lastName: 100, phone: 30, jobTitle: 100 })) {
    const value = "a".repeat(max);
    assert.ok(provisionUserSchema.safeParse({ ...identity, [key]: value }).success);
    assert.ok(!provisionUserSchema.safeParse({ ...identity, [key]: value + "a" }).success);
  }
  const email = "a".repeat(242) + "@example.org";
  assert.ok(provisionUserSchema.safeParse({ ...identity, email }).success);
  assert.ok(!provisionUserSchema.safeParse({ ...identity, email: "a" + email }).success);
});

test("rechaza individualmente atributos protegidos, credenciales y propiedades extra", () => {
  for (const key of ["id", "name", "isActive", "emailVerified", "lastLoginAt", "mustChangePassword",
    "temporaryPasswordExpiresAt", "createdBy", "updatedBy", "roles", "roleIds", "permissions",
    "token", "hash", "password", "extra"]) {
    assert.ok(!provisionUserSchema.safeParse({ ...identity, [key]: "synthetic" }).success);
  }
});
