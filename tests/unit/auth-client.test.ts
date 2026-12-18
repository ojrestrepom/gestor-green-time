import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { PERMISSIONS } from "@/constants/permissions";
import { changePassword, getSession, signIn, signOut } from "@/services/auth.service";
import { createLoginFlow, type Access } from "@/components/auth/login-flow";

const input = { email: "test@example.invalid", password: "  A\u0301 🌱 " };
const success = (data: unknown) => Response.json({ ok: true, data });
const accepted = () => success({ authenticated: true });
const closed = () => success({ authenticated: false });
const guest = () => success({ status: "UNAUTHENTICATED" });
const restricted = () => success({ status: "PASSWORD_CHANGE_REQUIRED" });
const profile = {
  status: "AUTHENTICATED",
  user: { id: "cfaf535c-cd93-4e75-a121-47a5bf0c18c7", firstName: "Test", lastName: "Uno", email: input.email },
  permissions: [PERMISSIONS.USERS_READ],
};
const failure = (status: number, code: string, retry?: string) =>
  Response.json({ ok: false, code, error: "interno" }, {
    status, headers: retry === undefined ? {} : { "Retry-After": retry },
  });

function mockHttp(t: TestContext, ...responses: (Response | Promise<Response> | Error)[]) {
  const calls: { url: string; options: RequestInit }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    calls.push({ url, options });
    const next = responses.shift();
    if (!next || next instanceof Error) throw next;
    return next;
  });
  return calls;
}

function coordinator() {
  let state: Access = { status: "checking" };
  const flow = createLoginFlow(update => {
    state = typeof update === "function" ? update(state) : update;
  });
  let clears = 0;
  return {
    ...flow, read: () => state, clears: () => clears,
    login: () => flow.run({ type: "login", input, clear: () => { clears++; } }),
    check: () => flow.run({ type: "check" }),
    logout: () => flow.run({ type: "logout" }),
  };
}

test("Cliente limita el transporte al origen y envía solo el JSON de inicio sin alterar la clave", async t => {
  const calls = mockHttp(t, accepted(), guest(), closed());
  assert.ok((await signIn(input)).ok);
  assert.ok((await getSession()).ok);
  assert.ok((await signOut()).ok);
  assert.deepEqual(calls.map(c => [c.url, c.options.method]), [
    ["/api/auth/sign-in", "POST"], ["/api/auth/session", "GET"], ["/api/auth/sign-out", "POST"],
  ]);
  for (const { options } of calls) {
    assert.equal(options.mode, "same-origin");
    assert.equal(options.credentials, "same-origin");
    assert.equal(options.cache, "no-store");
    assert.equal(options.redirect, "error");
  }
  assert.deepEqual(calls[0].options.headers, { "Content-Type": "application/json" });
  assert.equal(calls[0].options.body, JSON.stringify(input));
  for (const { options } of calls.slice(1)) {
    assert.equal(options.body, undefined);
    assert.equal(options.headers, undefined);
  }
});

test("La consulta inicial resuelve cuatro estados y descarta perfil y permisos de la vista", async t => {
  mockHttp(t, guest(), success({ status: "DENIED" }), restricted(), success(profile));
  const flow = coordinator();
  assert.equal(flow.read().status, "checking");
  for (const status of ["UNAUTHENTICATED", "DENIED", "PASSWORD_CHANGE_REQUIRED", "AUTHENTICATED"]) {
    await flow.check();
    assert.deepEqual(flow.read(), { status });
  }
});

test("Cliente rechaza perfiles, permisos y discriminantes incoherentes", async t => {
  const invalid = [
    { status: "UNKNOWN" }, { status: "DENIED", user: profile.user },
    { ...profile, permissions: ["invalid"] }, { ...profile, permissions: [...profile.permissions, ...profile.permissions] },
    { ...profile, user: { ...profile.user, email: "invalid" } }, { status: "AUTHENTICATED" },
  ];
  mockHttp(t, ...invalid.map(success));
  for (const item of invalid) assert.equal((await getSession()).ok, false, item.status);
});

test("HTML, JSON incompleto y respuestas contradictorias producen incertidumbre sin filtrar datos", async t => {
  const responses = [
    new Response("<html>interno</html>"),
    new Response("{", { headers: { "Content-Type": "application/json" } }),
    Response.json({ data: { authenticated: true } }), closed(),
    Response.json({ ok: true, data: { authenticated: true } }, { status: 201 }),
    failure(401, "FORBIDDEN"), failure(400, "UNKNOWN"),
  ];
  mockHttp(t, ...responses);
  for (let i = 0; i < responses.length; i++) {
    const result = await signIn(input);
    assert.ok(!result.ok && result.uncertain);
    assert.doesNotMatch(result.message, /interno/);
  }
});

test("Traduce errores HTTP con mensajes locales y conserva el rechazo uniforme", async t => {
  const cases = [
    [400, "INVALID_JSON", /procesar/], [401, "UNAUTHORIZED", /Correo electrónico o contraseña incorrectos/],
    [403, "FORBIDDEN", /no permitido/], [413, "PAYLOAD_TOO_LARGE", /tamaño/],
    [415, "UNSUPPORTED_MEDIA_TYPE", /procesar/], [429, "RATE_LIMIT_EXCEEDED", /Demasiadas/],
    [500, "INTERNAL_SERVER_ERROR", /temporalmente/], [503, "SERVICE_UNAVAILABLE", /temporalmente/],
  ] as const;
  mockHttp(t, ...cases.map(([status, code]) => failure(status, code)));
  for (const [status,, pattern] of cases) {
    const result = await signIn(input);
    assert.ok(!result.ok);
    assert.match(result.message, pattern);
    assert.doesNotMatch(result.message, /interno/);
    assert.equal(result.uncertain, status >= 500);
  }
});

test("Solo acepta campos de inicio conocidos y reemplaza detalles remotos", async t => {
  mockHttp(t, Response.json({
    ok: false, code: "VALIDATION_ERROR", error: "interno",
    details: ["email", "password", "other"].map(field => ({ field, message: "interno" })),
  }, { status: 400 }));
  const result = await signIn(input);
  assert.ok(!result.ok);
  assert.deepEqual(Object.keys(result.fields ?? {}), ["email", "password"]);
  assert.doesNotMatch(JSON.stringify(result), /interno/);
});

test("Retry-After interpreta segundos y fecha HTTP sin reintentar", async t => {
  const date = new Date(Date.now() + 60000).toUTCString();
  const calls = mockHttp(t, failure(429, "RATE_LIMIT_EXCEEDED", "12"), failure(429, "RATE_LIMIT_EXCEEDED", date));
  for (const pattern of [/12 segundos/, /\d+ segundos/]) {
    const result = await signIn(input);
    assert.ok(!result.ok);
    assert.match(result.message, pattern);
  }
  assert.equal(calls.length, 2);
});

test("Retry-After ausente, vencido o inválido mantiene el mensaje general", async t => {
  const values = [undefined, "-1", "3.5", "12abc", "invalid", new Date(0).toUTCString()];
  mockHttp(t, ...values.map(v => failure(429, "RATE_LIMIT_EXCEEDED", v)));
  for (let i = 0; i < values.length; i++) {
    const result = await signIn(input);
    assert.ok(!result.ok);
    assert.match(result.message, /más tarde/);
  }
});

test("Inicio excluye operaciones simultáneas, limpia la clave y espera la sesión efectiva", async t => {
  let finish!: (response: Response) => void;
  const delayed = new Promise<Response>(resolve => { finish = resolve; });
  const calls = mockHttp(t, accepted(), delayed);
  const flow = coordinator();
  const started = flow.login();
  await Promise.all([flow.login(), flow.check(), flow.logout()]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(flow.clears(), 1);
  assert.deepEqual(flow.read(), { status: "UNAUTHENTICATED", pending: true });
  assert.deepEqual(calls.map(c => c.options.method), ["POST", "GET"]);
  finish(restricted());
  await started;
  assert.equal(flow.read().status, "PASSWORD_CHANGE_REQUIRED");
});

test("Un rechazo conocido limpia la contraseña sin reintentar ni consultar sesión", async t => {
  const calls = mockHttp(t, failure(401, "UNAUTHORIZED"));
  const flow = coordinator();
  await flow.login();
  assert.equal(flow.read().status, "UNAUTHENTICATED");
  assert.equal(flow.clears(), 1);
  assert.equal(calls.length, 1);
});

test("El fallo posterior a un inicio aceptado se recupera solo por consulta", async t => {
  const calls = mockHttp(t, accepted(), new Error(), success(profile));
  const flow = coordinator();
  await flow.login();
  const state = flow.read();
  assert.ok(state.status === "recovery");
  assert.match(state.message, /confirmar el estado/);
  await flow.check();
  assert.equal(flow.read().status, "AUTHENTICATED");
  assert.deepEqual(calls.map(c => c.options.method), ["POST", "GET", "GET"]);
});

test("Inicio incierto por transporte o respuesta inválida requiere consulta explícita", async t => {
  const calls = mockHttp(t, new Error("interno"), guest(), new Response("invalid"), restricted());
  const flow = coordinator();
  for (const status of ["UNAUTHENTICATED", "PASSWORD_CHANGE_REQUIRED"]) {
    await flow.login();
    assert.equal(flow.read().status, "recovery");
    await flow.check();
    assert.equal(flow.read().status, status);
  }
  assert.equal(flow.clears(), 2);
  assert.deepEqual(calls.map(c => c.options.method), ["POST", "GET", "POST", "GET"]);
});

test("Consulta fallida no supone ausencia de sesión y cierre confirmado vuelve al formulario", async t => {
  mockHttp(t, failure(503, "SERVICE_UNAVAILABLE"), restricted(), closed());
  const flow = coordinator();
  await flow.check();
  assert.equal(flow.read().status, "recovery");
  await flow.check();
  await Promise.all([flow.logout(), flow.logout()]);
  assert.deepEqual(flow.read(), { status: "UNAUTHENTICATED" });
});

test("Cierre no confirmado permite verificar tanto revocación como denegación y sesión vigente", async t => {
  mockHttp(t, success(profile), new Error(), guest(), accepted(), success({ status: "DENIED" }),
    failure(503, "SERVICE_UNAVAILABLE"), success(profile));
  const flow = coordinator();
  await flow.check();
  for (const status of ["UNAUTHENTICATED", "DENIED", "AUTHENTICATED"]) {
    await flow.logout();
    assert.equal(flow.read().status, "recovery");
    await flow.check();
    assert.equal(flow.read().status, status);
  }
});

test("Una consulta tardía cancelada no reemplaza el resultado del nuevo montaje", async t => {
  let finish!: (response: Response) => void;
  const calls = mockHttp(t, new Promise<Response>(resolve => { finish = resolve; }), restricted());
  const flow = coordinator();
  const stale = flow.check();
  flow.cancel();
  assert.equal(calls[0].options.signal?.aborted, true);
  await flow.check();
  finish(guest());
  await stale;
  assert.equal(flow.read().status, "PASSWORD_CHANGE_REQUIRED");
});

test("Retry-After también acepta fechas HTTP históricas con día de semana coherente", async t => {
  const date = new Date(Date.now() + 120000);
  const [day, number, month, year, time] = date.toUTCString().split(" ");
  const weekday = date.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  const old = `${weekday}, ${number}-${month}-${year.slice(2)} ${time} GMT`;
  const ascii = `${day.slice(0, 3)} ${month} ${number.replace(/^0/, " ")} ${time} ${year}`;
  mockHttp(t, failure(429, "RATE_LIMIT_EXCEEDED", old), failure(429, "RATE_LIMIT_EXCEEDED", ascii));
  for (let i = 0; i < 2; i++) {
    const result = await signIn(input);
    assert.ok(!result.ok);
    assert.match(result.message, /segundos/);
  }
});

const changeInput = { currentPassword: "  A\u0301 🌱 ", newPassword: " 😀 ".repeat(8) };
const changed = () => success({ reauthenticationRequired: true });

function passwordFlow() {
  const flow = coordinator();
  const cleared: string[] = [];
  return {
    ...flow, cleared,
    change: () => flow.run({ type: "change", input: changeInput, clear: scope => cleared.push(scope) }),
  };
}

test("Cambio envía solo los dos valores literales y rechaza redirecciones", async t => {
  const calls = mockHttp(t, changed());
  const extended = { ...changeInput, confirmation: "local", userId: "extra" };
  assert.ok((await changePassword(extended)).ok);
  const [{ url, options }] = calls;
  assert.equal(url, "/api/auth/change-password");
  assert.equal(options.method, "POST");
  assert.equal(options.redirect, "error");
  assert.equal(options.credentials, "same-origin");
  assert.deepEqual(JSON.parse(String(options.body)), changeInput);
});

test("Cambio exige confirmación estricta, JSON y estado 200", async t => {
  const redirect = changed();
  Object.defineProperty(redirect, "redirected", { value: true });
  const cases = [redirect, success({}), success({ reauthenticationRequired: false }),
    success({ reauthenticationRequired: true, extra: true }), Response.json({ ok: true, data: {}, extra: true }),
    new Response("{", { headers: { "Content-Type": "application/json" } }), new Response("ok"),
    failure(200, "UNAUTHORIZED"), failure(401, "FORBIDDEN"), new Response(null, { status: 302 })];
  mockHttp(t, ...cases);
  for (let i = 0; i < cases.length; i++) {
    const result = await changePassword(changeInput);
    assert.ok(!result.ok && result.uncertain);
  }
});

test("Solo permite el cambio tras comprobar la restricción y exige nueva autenticación", async t => {
  const calls = mockHttp(t, restricted(), changed());
  const flow = passwordFlow();
  await flow.change();
  assert.equal(calls.length, 0);
  await flow.check();
  await flow.change();
  await flow.change();
  assert.deepEqual(flow.read(), { status: "UNAUTHENTICATED", notice: "changed" });
  assert.deepEqual(flow.cleared, ["all"]);
  assert.equal(calls.length, 2);
});

test("Repeticiones por botón o teclado, consulta y cierre no compiten con el cambio", async t => {
  const pending = Promise.withResolvers<Response>();
  const calls = mockHttp(t, restricted(), pending.promise);
  const flow = passwordFlow();
  await flow.check();
  const change = flow.change();
  await Promise.all([flow.change(), flow.change(), flow.logout(), flow.check()]);
  assert.deepEqual(flow.read(), { status: "PASSWORD_CHANGE_REQUIRED", operation: "CHANGING_PASSWORD" });
  assert.equal(calls.length, 2);
  pending.resolve(changed());
  await change;
});

test("El cambio tardío cancelado no limpia campos ni sobrescribe una consulta posterior", async t => {
  const pending = Promise.withResolvers<Response>();
  mockHttp(t, restricted(), pending.promise, guest());
  const flow = passwordFlow();
  await flow.check();
  const change = flow.change();
  flow.cancel();
  await flow.check();
  pending.resolve(changed());
  await change;
  assert.deepEqual(flow.read(), { status: "UNAUTHENTICATED" });
  assert.deepEqual(flow.cleared, []);
});

for (const field of ["currentPassword", "newPassword", undefined]) {
  test("Limpieza por VALIDATION_ERROR con campo " + (field ?? "ambiguo"), async t => {
    const response = Response.json({
      ok: false, code: "VALIDATION_ERROR", error: "interno",
      details: field ? [{ field, message: "privado" }] : undefined,
    }, { status: 400 });
    mockHttp(t, restricted(), response);
    const flow = passwordFlow();
    await flow.check();
    await flow.change();
    const state = flow.read();
    assert.ok(state.status === "PASSWORD_CHANGE_REQUIRED");
    assert.doesNotMatch(JSON.stringify(state), /interno|privado/);
    assert.deepEqual(flow.cleared, field === "newPassword" ? [] : [field ? "current" : "all"]);
  });
}

test("429 limpia todas las claves y bloquea otro intento hasta Retry-After sin reenvío", async t => {
  const calls = mockHttp(t, restricted(), failure(429, "RATE_LIMIT_EXCEEDED", "15"), changed());
  const clock = t.mock.method(Date, "now", () => 10000);
  const flow = passwordFlow();
  await flow.check();
  await flow.change();
  await flow.change();
  assert.deepEqual(flow.cleared, ["all"]);
  assert.equal(calls.length, 2);
  clock.mock.mockImplementation(() => 25000);
  await flow.change();
  assert.equal(calls.length, 3);
});

test("Pérdida o denegación de sesión borra los datos sin anunciar éxito", async t => {
  mockHttp(t, restricted(), failure(401, "UNAUTHORIZED"), restricted(), failure(403, "FORBIDDEN"));
  const flow = passwordFlow();
  await flow.check();
  await flow.change();
  assert.deepEqual(flow.read(), { status: "UNAUTHENTICATED", notice: "expired" });
  await flow.check();
  await flow.change();
  assert.deepEqual(flow.read(), { status: "DENIED" });
  assert.deepEqual(flow.cleared, ["all", "all"]);
});

for (const status of ["UNAUTHENTICATED", "PASSWORD_CHANGE_REQUIRED", "AUTHENTICATED", "DENIED"]) {
  test("Cambio incierto mantiene recuperación tras fallo y solo consulta " + status, async t => {
    const calls = mockHttp(t, restricted(), new TypeError(), new TypeError(),
      success(status === "AUTHENTICATED" ? profile : { status }));
    const flow = passwordFlow();
    await flow.check();
    await flow.change();
    assert.deepEqual(flow.cleared, ["all"]);
    assert.equal(flow.read().status, "recovery");
    await flow.check();
    const recovery = flow.read();
    assert.ok(recovery.status === "recovery" && recovery.change);
    await flow.check();
    const state = flow.read();
    assert.equal(state.status, status);
    if (state.status === "UNAUTHENTICATED") assert.equal(state.notice, "uncertain");
    if (state.status === "PASSWORD_CHANGE_REQUIRED") assert.ok(state.unconfirmed);
    assert.deepEqual(calls.map(c => c.options.method), ["GET", "POST", "GET", "GET"]);
  });
}

test("Tiempo agotado, fallo interno o respuesta perdida antes o después del cambio exigen consulta", async t => {
  const cases = [new DOMException("timeout", "TimeoutError"), failure(500, "INTERNAL_SERVER_ERROR"),
    failure(503, "SERVICE_UNAVAILABLE"), success({ reauthenticationRequired: "true" }), new TypeError()];
  const calls = mockHttp(t, ...cases.flatMap(value => [restricted(), value]));
  for (let i = 0; i < cases.length; i++) {
    const flow = passwordFlow();
    await flow.check();
    await flow.change();
    assert.equal(flow.read().status, "recovery");
    assert.deepEqual(flow.cleared, ["all"]);
  }
  assert.equal(calls.length, 2 * cases.length);
});
