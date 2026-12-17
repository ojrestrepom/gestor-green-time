import assert from "node:assert/strict";
import test from "node:test";
import { createUserSchema, provisionUserSchema } from "../../src/validators/user.validation";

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

const id = "abcdef01-1234-4123-8123-123456789abc";
const input = { ...identity, roleIds: [id.toUpperCase()] };

test("el alta normaliza UUID y conserva el contrato privado del perfil", () => {
  for (const optional of [{}, { phone: "001", jobTitle: "Técnica" }]) {
    const { roleIds, ...profile } = createUserSchema.parse({ ...input, ...optional });
    assert.deepEqual(roleIds, [id]);
    assert.equal(profile.email, "ana@example.invalid");
    assert.deepEqual(provisionUserSchema.parse(profile), provisionUserSchema.parse({ ...identity, ...optional }));
  }
});

test("el alta exige identidad y roles únicos válidos", () => {
  for (const key of Object.keys(input)) {
    assert.ok(!createUserSchema.safeParse({ ...input, [key]: undefined }).success);
  }
  for (const roleIds of [id, [], ["x"], [id, id], [id, id.toUpperCase()]]) {
    assert.ok(!createUserSchema.safeParse({ ...input, roleIds }).success);
  }
});

test("el alta rechaza credenciales, permisos y atributos de servidor", () => {
  for (const key of ["id", "name", "password", "temporaryPassword", "isActive", "emailVerified",
    "mustChangePassword", "temporaryPasswordExpiresAt", "lastLoginAt", "createdBy", "updatedBy",
    "actorId", "permissions", "extra"]) {
    assert.ok(!createUserSchema.safeParse({ ...input, [key]: "extra" }).success);
  }
});
