import assert from "node:assert/strict";
import test from "node:test";
import { notFound, redirect } from "next/navigation";
import { DatabaseError } from "pg";
import { z } from "zod";
import { apiSuccess, readJson } from "@/server/api/api-response";
import { handleApiError } from "@/server/api/handle-api-error";
import { AppError } from "@/server/errors/app-error";
import { emailSchema } from "@/validators/common.validation";

const request = (body: string) => new Request("https://example.invalid", { method: "POST", body });
const internal = { ok: false, error: "Ocurrió un error interno en el servidor.", code: "INTERNAL_SERVER_ERROR" };

test("éxito JSON 200 y creación 201", async () => {
  for (const status of [200, 201]) {
    const data = { example: true };
    const response = status === 200 ? apiSuccess(data) : apiSuccess(data, status);
    assert.equal(response.status, status);
    assert.match(response.headers.get("Content-Type") ?? "", /^application\/json/);
    assert.deepEqual(await response.json(), { ok: true, data });
  }
});

test("sin datos se devuelve null y se conservan valores falsos", async () => {
  assert.deepEqual(await apiSuccess().json(), { ok: true, data: null });
  for (const value of [undefined, null, false, 0, ""]) {
    assert.deepEqual(await apiSuccess(value).json(), { ok: true, data: value ?? null });
  }
});

test("rechaza estados incompatibles con un éxito JSON", () => {
  for (const status of [199, 200.5, 204, 205, 300, 404, 500]) {
    assert.throws(() => apiSuccess(null, status), RangeError);
  }
});

test("AppError expone solo campos autorizados y tiene prioridad sobre cause", async () => {
  const cause = Object.assign(new DatabaseError("interno", 0, "error"), { code: "23505" });
  const detail = { field: "example", message: "Revise el campo.", extra: "privado" };
  const response = handleApiError(new AppError("Solicitud inválida.", 400, "BAD_REQUEST", [detail], { cause }));
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    ok: false, code: "BAD_REQUEST", error: "Solicitud inválida.",
    details: [{ field: "example", message: "Revise el campo." }],
  });
});

test("omite detalles vacíos", async () => {
  const response = handleApiError(new AppError("Acceso denegado.", 403, "FORBIDDEN", []));
  assert.deepEqual(await response.json(), { ok: false, error: "Acceso denegado.", code: "FORBIDDEN" });
});

test("Zod produce 400 y detalles en español", async () => {
  const result = z.object({ email: emailSchema }).safeParse({ email: "dato-privado" });
  assert.ok(!result.success);
  const response = handleApiError(result.error);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    ok: false, code: "VALIDATION_ERROR", error: "La información proporcionada no es válida.",
    details: [{ field: "email", message: "Ingrese un correo electrónico válido." }],
  });
});

test("PostgreSQL temporal se traduce a 503 sin exponer información", async () => {
  const response = handleApiError(Object.assign(new DatabaseError("privado", 0, "error"), { code: "40P01" }));
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    ok: false, code: "SERVICE_UNAVAILABLE", error: "El servicio no está disponible temporalmente.",
  });
});

test("lee un cuerpo JSON válido", async () => {
  assert.deepEqual(await readJson(request('{"value":42}')), { value: 42 });
});

test("solo el análisis de un cuerpo mal formado produce INVALID_JSON", async () => {
  const error = await readJson(request('{"privado":')).catch((cause: unknown) => cause);
  assert.ok(error instanceof AppError);
  assert.ok(error.cause instanceof SyntaxError);
  const response = handleApiError(error);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    ok: false, code: "INVALID_JSON", error: "El cuerpo de la solicitud no contiene JSON válido.",
  });
});

test("errores de lectura no se reclasifican como JSON inválido", async () => {
  const body = request("null");
  await body.text();
  await assert.rejects(readJson(body), TypeError);
});

test("SyntaxError ajeno y errores inesperados devuelven únicamente el contrato 500", async () => {
  for (const error of [new SyntaxError("privado"), new Error("privado"), null, { code: "23505" }]) {
    const response = handleApiError(error);
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), internal);
  }
});

test("AppError 5xx oculta mensaje, detalles, causa, código interno y stack", async () => {
  for (const status of [500, 503]) {
    const error = new AppError("privado", status, "PRIVATE", [{ field: "", message: "privado" }], {
      cause: new Error("privado"),
    });
    const response = handleApiError(error);
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), status === 500 ? internal : {
      ok: false, code: "SERVICE_UNAVAILABLE", error: "El servicio no está disponible temporalmente.",
    });
  }
});

test("las señales de navegación de Next.js se propagan", () => {
  for (const action of [notFound, () => redirect("/")]) {
    assert.throws(action, (signal: unknown) => {
      assert.throws(() => handleApiError(signal), (error: unknown) => error === signal);
      return true;
    });
  }
});
