import { signInSchema } from "../../src/validators/auth.validation";
import { APIError } from "better-auth/api";
import assert from "node:assert/strict";
import { createRequire, type ResolveHook } from "node:module";
import test from "node:test";
import { randomBytes, randomUUID } from "node:crypto";
import { AppError } from "../../src/server/errors/app-error";

// Solo en este proceso de pruebas. next/navigation requiere React ordinario fuera de Next.
const load = createRequire(import.meta.url);
// Node 24 incorpora el registro síncrono. Los tipos instalados de Node 20 solo declaran ResolveHook.
const { registerHooks } = load("node:module") as {
  registerHooks(options: { resolve: ResolveHook }): { deregister(): void };
};
const hook = registerHooks({
  resolve(specifier, context, next) {
    return next(specifier, specifier === "server-only" ? { ...context, conditions: ["react-server"] } : context);
  },
});
const { publicSession, appendAuthCookies, signInError, requireAuthOrigin, readAuthJson, authError, authSuccess }: typeof import("../../src/server/auth/auth-http") =
  load("../../src/server/auth/auth-http.ts");
const { authLimits, counterKey, normalizeTrustedIp, retrySeconds, RateLimitError }:
  typeof import("../../src/server/auth/rate-limit") = load("../../src/server/auth/rate-limit.ts");
hook.deregister();

const origin = "https://app.example.invalid:8443";
const env = { BETTER_AUTH_URL: origin + "/", BETTER_AUTH_SECRET: randomBytes(40).toString("hex") };
const request = (headers: Record<string, string>) => new Request(origin, { headers });
const json = { "content-type": "application/json" };
const post = (body: BodyInit | null, headers: Record<string, string> = json) =>
  new Request(origin, { method: "POST", body, headers, duplex: "half" } as RequestInit);

async function failure(req: Request, status: number, code: string) {
  const error = await readAuthJson(req).catch((e: unknown) => e);
  assert.ok(error instanceof AppError && !error.cause);
  const response = authError(error);
  assert.equal(response.status, status);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const data = await response.json();
  assert.equal(data.code, code);
  assert.ok(!JSON.stringify(data).includes("privado"));
}

test("origen exacto con o sin Fetch Metadata, independiente de Host", () => {
  for (const headers of [{ origin }, { origin, "sec-fetch-site": "same-origin", host: "otro.invalid" }]) {
    requireAuthOrigin(new Request(origin, { headers: headers as HeadersInit }), env);
  }
});

test("origen ausente, nulo, ambiguo, externo o cross-site se rechaza con 403", () => {
  for (const value of [undefined, "null", "inválido", origin + "/", origin + ", " + origin,
    origin.replace("https:", "http:"), origin.replace("8443", "8444"), origin.replace("app.", "externo.")]) {
    const headers: Record<string, string> = { host: new URL(origin).host, "x-forwarded-host": new URL(origin).host,
      referer: origin, "x-forwarded-for": "127.0.0.1", "x-real-ip": "::1", forwarded: "for=127.0.0.1" };
    if (value) headers.origin = value;
    assert.throws(() => requireAuthOrigin(request(headers), env), { statusCode: 403, code: "FORBIDDEN" });
  }
  for (const site of ["cross-site", "same-origin, cross-site"]) {
    assert.throws(() => requireAuthOrigin(request({ origin, "sec-fetch-site": site }), env), { statusCode: 403 });
  }
});

test("JSON UTF-8 con parámetros compatibles y fragmentación multibyte hasta 8192 bytes", async () => {
  const value = "😀".repeat(2047) + "ab";
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  assert.equal(bytes.length, 8192);
  const stream = new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += 3) controller.enqueue(bytes.subarray(i, i + 3));
      controller.close();
    },
  });
  assert.equal(await readAuthJson(post(stream, { "content-type": 'Application/JSON; charset="UTF-8"' })), value);
  assert.deepEqual(await readAuthJson(post("{}", { ...json, "content-length": "2" })), {});
});

test("413 por longitud declarada o real y cancelación al superar 8192 bytes", async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(8192));
      controller.enqueue(new Uint8Array(1));
    },
    cancel() { cancelled = true; },
  });
  await failure(post(stream, { ...json, "content-length": "1" }), 413, "PAYLOAD_TOO_LARGE");
  assert.ok(cancelled);
  await failure(post(JSON.stringify("a".repeat(8191))), 413, "PAYLOAD_TOO_LARGE");
  await failure(post("{}", { ...json, "content-length": "8193" }), 413, "PAYLOAD_TOO_LARGE");
});

test("415 ante medios, charset y codificaciones incompatibles", async () => {
  for (const type of ["", "text/json", "application/jsonp", "application/json; charset=latin1",
    "application/json, text/plain"]) {
    await failure(post("{}", { "content-type": type }), 415, "UNSUPPORTED_MEDIA_TYPE");
  }
  await failure(post("{}", { ...json, "content-encoding": "gzip" }), 415, "UNSUPPORTED_MEDIA_TYPE");
});

test("400 sin cuerpo, sintaxis o UTF-8 inválidos, interrupción y longitud contradictoria", async () => {
  for (const body of [null, "", " ", '{"privado":', new Uint8Array([34, 255, 34]),
    new ReadableStream({ start(controller) { controller.error(new Error("privado")); } })]) {
    await failure(post(body), 400, "INVALID_JSON");
  }
  for (const length of ["-1", "2, 2", "1", "3"]) {
    await failure(post("{}", { ...json, "content-length": length }), 400, "INVALID_JSON");
  }
});

test("IP confiable canónica, IPv4 mapeada y rechazo de entradas ambiguas", () => {
  assert.equal(normalizeTrustedIp("2001:0DB8:0:0:0:0:0:1"), "2001:db8::1");
  for (const value of ["192.0.2.1", "::ffff:192.0.2.1", "0:0:0:0:0:ffff:c000:201"]) {
    assert.equal(normalizeTrustedIp(value), "192.0.2.1");
  }
  for (const value of ["", "host", "192.0.2.1:88", "127.1", "fe80::1%eth0", "192.0.2.1, 192.0.2.2"]) {
    assert.throws(() => normalizeTrustedIp(value), { statusCode: 503 });
  }
});

test("HMAC determinista con separación por operación, dimensión, valor y secreto", () => {
  const value = randomUUID();
  const key = counterKey(env, "session", "ip", value);
  assert.equal(key, counterKey({ ...env }, "session", "ip", value));
  assert.equal(new Set([key, counterKey(env, "session", "global", value),
    counterKey(env, "sign-in", "ip", value), counterKey(env, "session", "ip", value + "x"),
    counterKey({ ...env, BETTER_AUTH_SECRET: randomUUID() }, "session", "ip", value)]).size, 5);
  for (const id of [value, "persona@example.invalid", "192.0.2.1"]) {
    const stored = counterKey(env, "sign-in", "account", id);
    assert.ok(!stored.includes(id) && !stored.includes("|") && !stored.includes(env.BETTER_AUTH_SECRET));
  }
});

test("políticas aprobadas y espera entera más conservadora", () => {
  assert.deepEqual(authLimits, {
    "sign-in": { seconds: 300, global: 100, ip: 30, account: 5 },
    "change-password": { seconds: 900, global: 100, ip: 30, user: 5 },
    session: { seconds: 60, global: 600, ip: 120 },
    "sign-out": { seconds: 60, global: 120, ip: 30 },
  });
  assert.equal(retrySeconds(1000, 1001, 3001), 3);
  assert.equal(retrySeconds(1000, 2000), 1);
});

test("respuestas privadas no almacenables con 429, 503 y éxito mínimo", async () => {
  const limited = authError(new RateLimitError(17));
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("retry-after"), "17");
  assert.deepEqual(await limited.json(), { ok: false, code: "RATE_LIMIT_EXCEEDED",
    error: "Demasiadas solicitudes. Intente nuevamente más tarde." });
  const offline = authError(new AppError("SQL privado", 503, "SERVICE_UNAVAILABLE"));
  assert.equal(offline.status, 503);
  assert.ok(!(await offline.text()).includes("privado"));
  const success = authSuccess({ authenticated: false });
  for (const response of [limited, offline, success]) assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(success.status, 200);
});

test("Inicio estricto, normalización del correo y contraseña intacta", () => {
  const password = " ① ";
  const input = { email: " Ana@Example.invalid ", password };
  assert.deepEqual(signInSchema.parse(input), { email: "ana@example.invalid", password });
  for (const key of ["rememberMe", "userId", "roleIds", "callbackURL"]) {
    assert.ok(!signInSchema.safeParse({ ...input, [key]: true }).success);
  }
  for (const value of ["", "x".repeat(257)]) assert.ok(!signInSchema.safeParse({ ...input, password: value }).success);
});

test("Solo el rechazo acreditado de Better Auth produce el 401 uniforme", async () => {
  const rejected = new APIError("UNAUTHORIZED", { code: "INVALID_EMAIL_OR_PASSWORD", message: "interno" });
  const response = authError(signInError(rejected));
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { ok: false, code: "UNAUTHORIZED", error: "Correo o contraseña incorrectos." });
  assert.equal(authError(signInError(new APIError("INTERNAL_SERVER_ERROR"))).status, 500);
});

test("Set-Cookie independientes, expiración y exclusión de otros encabezados", () => {
  const values = ["a=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/", "b=; Max-Age=0; Path=/"];
  const source = new Headers({ location: origin });
  for (const value of [...values, "c=otro"]) source.append("Set-Cookie", value);
  const response = appendAuthCookies(authSuccess({ authenticated: false }), source, ["a", "b"]);
  assert.deepEqual(response.headers.getSetCookie(), values);
  assert.ok(!response.headers.has("location"));
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("Solo la sesión ordinaria proyecta perfil y permisos para la misma identidad", () => {
  const userId = randomUUID(), sessionId = randomUUID();
  const user = { id: userId, firstName: "Ana", lastName: "Díaz", email: "ana@example.invalid" };
  const profile = { ...user, token: randomUUID() };
  for (const status of ["UNAUTHENTICATED", "DENIED", "PASSWORD_CHANGE_REQUIRED"] as const) {
    const access = { status, userId, sessionId };
    assert.deepEqual(publicSession(access, profile, []), { status });
  }
  const access = { status: "AUTHENTICATED" as const, userId, sessionId };
  assert.deepEqual(publicSession(access, profile, []), { status: access.status, user, permissions: [] });
  assert.throws(() => publicSession(access, { ...profile, id: randomUUID() }, []));
});
