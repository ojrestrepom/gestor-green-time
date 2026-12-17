import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { handleValidationError } from "@/server/errors/validation-error";
import {
  emailSchema, firstNameSchema, jobTitleSchema, lastNameSchema, passwordSchema,
  phoneSchema, uuidSchema,
} from "@/validators/common.validation";

test("UUID admite distintas versiones y rechaza formatos inválidos", () => {
  for (const version of [4, 7]) {
    assert.ok(uuidSchema.safeParse(`00000000-0000-${version}000-8000-000000000000`).success);
  }
  assert.ok(!uuidSchema.safeParse("incorrecto").success);
});

test("correo normalizado, sin espacios internos y con formato válido", () => {
  assert.equal(emailSchema.parse("  TEST@Example.Invalid  "), "test@example.invalid");
  for (const value of ["", "a b@example.invalid", "test@", "test", "x@a b.invalid"]) {
    assert.ok(!emailSchema.safeParse(value).success);
  }
});

test("correo de 254 y 255 caracteres tras recortar", () => {
  const email = ["a".repeat(60) + "@" + "a".repeat(63), "b".repeat(63), "c".repeat(62), "es"].join(".");
  assert.equal(email.length, 254);
  assert.equal(emailSchema.parse(" " + email + " "), email);
  assert.ok(!emailSchema.safeParse("a" + email).success);
});

for (const size of [14, 15, 128, 129]) {
  test(`contraseña ASCII de ${size} caracteres`, () => {
    assert.equal(passwordSchema.safeParse("a".repeat(size)).success, size === 15 || size === 128);
  });
}

test("contraseña conserva espacios, mayúsculas y Unicode sin normalización", () => {
  const value = "  TeSt-e\u0301-Á-例-😀  ";
  assert.equal(passwordSchema.parse(value), value);
  assert.equal(passwordSchema.parse(" ".repeat(15)), " ".repeat(15));
});

test("Zod cuenta puntos de código y Better Auth compara unidades UTF-16", () => {
  const short = "😀".repeat(8);
  assert.equal(short.length, 16);
  assert.ok(!passwordSchema.safeParse(short).success);
  assert.equal(passwordSchema.parse("😀".repeat(15)).length, 30);
  const long = "😀".repeat(128);
  assert.equal(passwordSchema.parse(long).length, 256);
  assert.ok(!passwordSchema.safeParse(long + "a").success);
});

for (const [label, schema] of [["nombres", firstNameSchema], ["apellidos", lastNameSchema]] as const) {
  test(`${label} obligatorios, tildes y límite de longitud`, () => {
    for (const value of ["", "  ", null, undefined]) assert.ok(!schema.safeParse(value).success);
    assert.equal(schema.parse("  María  José-Áñez  "), "María  José-Áñez");
    assert.equal(schema.parse("a".repeat(100) + " ").length, 100);
    assert.ok(!schema.safeParse("a".repeat(101)).success);
  });
}

test("teléfono y cargo conservan texto y dejan el vacío al esquema de operación", () => {
  assert.equal(phoneSchema.parse(" +00 (01) 001 ext. 7 "), "+00 (01) 001 ext. 7");
  assert.ok(!phoneSchema.safeParse(123).success);
  for (const [schema, limit] of [[phoneSchema, 30], [jobTitleSchema, 100]] as const) {
    assert.equal(schema.parse("  "), "");
    assert.equal(schema.parse(" " + "a".repeat(limit)).length, limit);
    assert.ok(!schema.safeParse("a".repeat(limit + 1)).success);
  }
});

test("rutas anidadas, arreglos y múltiples errores por campo", () => {
  const result = z.object({
    address: z.object({ city: z.string().min(5).regex(/^Z/) }),
    items: z.array(z.object({ quantity: z.number() })),
  }).safeParse({ address: { city: "a" }, items: [{ quantity: "dato-privado" }] });
  assert.ok(!result.success);
  const error = handleValidationError(result.error);
  assert.equal(error.statusCode, 400);
  assert.equal(error.code, "VALIDATION_ERROR");
  assert.deepEqual(error.details?.map(d => d.field), ["address.city", "address.city", "items.0.quantity"]);
  assert.doesNotMatch(JSON.stringify(error.details), /dato-privado|Invalid|expected/);
});

test("error general con mensaje arbitrario no refleja la entrada", () => {
  const result = z.string().refine(() => false, "dato-privado").safeParse("dato-privado");
  assert.ok(!result.success);
  assert.deepEqual(handleValidationError(result.error).details, [
    { field: "", message: "El valor proporcionado no es válido." },
  ]);
});
