import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { PassThrough } from "node:stream";
import test from "node:test";
import { getCookies } from "better-auth/cookies";
import { localOrigin, verifyAuth } from "../../scripts/lib/auth-verification";
import { permissionCatalog } from "../../src/constants/permissions";

const env = { BETTER_AUTH_URL: "http://localhost:3000", BETTER_AUTH_SECRET: randomBytes(40).toString("hex") };
test("Verificador privado rechaza destinos y entornos ajenos a DEV", () => {
  assert.equal(localOrigin(env, {}), env.BETTER_AUTH_URL);
  for (const origin of ["https://example.invalid", "http://localhost.example.invalid", "http://127.0.0.1:0",
    "http://example.invalid@localhost", "http://localhost/ruta", "http://localhost?x", "http://0.0.0.0"]) {
    assert.throws(() => localOrigin({ ...env, BETTER_AUTH_URL: origin }, {}));
  }
  for (const value of [{ NODE_ENV: "production" }, { NODE_ENV: "test" }, { NODE_ENV: "desconocido" },
    { NODE_TEST_CONTEXT: "test" }, { BETTER_AUTH_URL: "https://example.invalid" }, { NODE_DEBUG: "http" }]) {
    assert.throws(() => localOrigin(env, value));
  }
});

type Scenario = "normal" | "redirect" | "cancel" | "invalid" | "limited" | "missing" | "unexpected" |
  "partial" | "identity" | "replay" | "expiry" | "cache" | "args" | "pipe" | "target" | "logout";

async function exercise(mode: Scenario) {
  const email = randomUUID() + "@example.invalid";
  const id = randomUUID();
  const password = " 😀" + randomUUID() + " ";
  const token = randomUUID() + "+/=";
  const lines = [email, mode === "cancel" ? "\u0003" : password];
  const input = Object.assign(new PassThrough(), {
    isTTY: mode !== "pipe", isRaw: false,
    setRawMode(value: boolean) { this.isRaw = value; return this; },
  });
  input.pause();
  let output = "", prompted = 0, prepared = 0;
  const terminal = { isTTY: true, write(text: string) {
    output += text;
    if (text.endsWith(": ")) {
      const answer = lines[prompted++];
      setImmediate(() => input.write(answer + "\r"));
    }
    return true;
  } };
  const paths: string[] = [];
  let origin = "";
  let valid = true, closed = false;
  const server = createServer(async (req, res) => {
    const path = req.url!.slice("/api/auth/".length);
    paths.push(path);
    const { sessionToken, sessionData } = getCookies({ baseURL: origin });
    const pair = sessionToken.name + "=" + encodeURIComponent(token);
    const attributes = "; Path=/; HttpOnly; SameSite=Lax";
    const extra = sessionData.name + "=; Max-Age=0" + attributes;
    const post = path !== "session";
    valid &&= req.method === (post ? "POST" : "GET") && (!post || req.headers.origin === origin);
    const cookie = req.headers.cookie;
    const reply = (data: object) => res.end(JSON.stringify({ ok: true, data }));
    res.setHeader("content-type", "application/json");
    res.setHeader("cache-control", "no-store");
    if (mode === "redirect") {
      res.writeHead(307, { location: origin + "/wrong" }).end();
      return;
    }
    if (path === "sign-in") {
      let body = "";
      for await (const chunk of req) body += chunk;
      valid &&= !cookie && body === JSON.stringify({ email, password });
      if (mode === "invalid" || mode === "limited") {
        res.writeHead(mode === "limited" ? 429 : 401, { "retry-after": "19" }).end(password);
        return;
      }
      res.setHeader("set-cookie", [extra, pair + attributes]);
      if (mode === "partial") {
        res.write("{");
        res.end();
        return;
      }
      if (mode === "cache") res.removeHeader("cache-control");
      reply({ authenticated: true });
    } else if (path === "sign-out") {
      valid &&= cookie === pair;
      closed = true;
      if (mode === "logout") {
        res.writeHead(503).end(token);
        return;
      }
      const expires = "; Expires=Thu, 01 Jan 1970 00:00:00 GMT";
      res.setHeader("set-cookie", [extra, pair + attributes + (mode === "expiry" ? "" : expires)]);
      reply({ authenticated: false });
    } else {
      valid &&= cookie === ([3, 6].includes(paths.length) ? pair : undefined);
      if (!cookie || (closed && mode !== "replay")) return void reply({ status: "UNAUTHENTICATED" });
      const permissions: string[] = permissionCatalog.map(p => p.code);
      if (mode === "missing") permissions.pop();
      if (mode === "unexpected") permissions.push("unknown");
      reply({ status: "AUTHENTICATED", user: { id: mode === "identity" ? randomUUID() : id, email }, permissions });
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    origin = "http://127.0.0.1:" + address.port;
    const status = await verifyAuth(mode === "args" ? [password] : [], input as unknown as NodeJS.ReadStream,
      terminal as NodeJS.WriteStream, async () => {
        prepared++;
        return { origin, confirm: async () => {
          if (mode === "target") throw new Error(token);
          return { id, email };
        } };
      });
    assert.ok(valid && !input.isRaw && !input.listenerCount("data"));
    assert.ok([email, password, token, encodeURIComponent(token), id].every(value => !output.includes(value)));
    return { status, paths, prompted, prepared, output };
  } finally {
    server.close();
    await once(server, "close");
  }
}

test("Verificador privado rechaza argumentos y entrada redirigida antes de conectar", async () => {
  for (const mode of ["args", "pipe"] as const) {
    const result = await exercise(mode);
    assert.ok(result.status === 1 && !result.prepared && !result.prompted);
  }
});

test("Sin redirecciones ni captura si el servidor no acredita DEV", async () => {
  for (const mode of ["redirect", "target"] as const) {
    const result = await exercise(mode);
    assert.ok(result.status === 1 && !result.prompted && result.paths.length === 1);
  }
});

test("Cancelación de entrada privada sin intentar login", async () => {
  const result = await exercise("cancel");
  assert.ok(result.status === 130 && result.paths.length === 1);
});

test("Recorrido con cookies independientes, expiración y reutilización aislada", async () => {
  const result = await exercise("normal");
  assert.equal(result.status, 0);
  assert.deepEqual(result.paths, ["session", "sign-in", "session", "sign-out", "session", "session"]);
});

test("Rechazo y Retry-After sanitizados sin reintentos", async () => {
  for (const mode of ["invalid", "limited"] as const) {
    const result = await exercise(mode);
    assert.ok(result.status === 1 && result.paths.length === 2);
    assert.ok(result.output.includes(mode === "limited" ? "19 segundos" : "rechazada"));
  }
});

test("Identidad, permisos o caché incorrectos provocan un único intento de cierre", async () => {
  for (const mode of ["missing", "unexpected", "identity", "cache", "partial"] as const) {
    const result = await exercise(mode);
    assert.ok(result.status === 1 && result.paths.at(-1) === "sign-out" && result.output.includes("persistente"));
    assert.equal(result.paths.filter(p => p === "sign-out").length, 1);
  }
});

test("No confirmar revocación ante cookie reutilizable, expiración ausente o cierre fallido", async () => {
  for (const mode of ["replay", "expiry", "logout"] as const) {
    const result = await exercise(mode);
    assert.ok(result.status === 1 && result.output.includes("incierto") && !result.output.includes("satisfactoria"));
    assert.equal(result.paths.filter(p => p === "sign-out").length, 1);
  }
});
