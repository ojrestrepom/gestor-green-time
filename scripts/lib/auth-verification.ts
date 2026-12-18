import { request as http } from "node:http";
import { request as https } from "node:https";
import { lookup } from "node:dns/promises";
import { getCookies, parseSetCookieHeader } from "better-auth/cookies";
import { permissionCatalog } from "../../src/constants/permissions";
import { getBetterAuthSecret, getBetterAuthUrl } from "../../src/server/env";
import { signInSchema } from "../../src/validators/auth.validation";
import { cancelled, withPrivateInput } from "./bootstrap-terminal";

type Environment = NodeJS.Dict<string>;
type Target = { origin: string; confirm(): Promise<{ id: string; email: string }> };
type Operation = "session" | "sign-in" | "sign-out";
const loopback = ["127.0.0.1", "::1"];

export function localOrigin(env: Environment, inherited: Environment) {
  for (const source of [env, inherited]) {
    if ((source.NODE_ENV !== undefined && source.NODE_ENV !== "development") ||
        source.NODE_TEST_CONTEXT || source.BETTER_AUTH_SECRETS || source.NODE_DEBUG ||
        source.NODE_TLS_REJECT_UNAUTHORIZED === "0") throw new Error();
  }
  for (const key of ["DATABASE_URL", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL"]) {
    if (inherited[key] !== undefined && inherited[key] !== env[key]) throw new Error();
  }
  getBetterAuthSecret(env);
  if (!/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:[1-9]\d{0,4})?\/?$/i.test(env.BETTER_AUTH_URL ?? "")) {
    throw new Error();
  }
  return getBetterAuthUrl(env);
}

async function localClient(origin: string) {
  const url = new URL(origin);
  const host = url.hostname === "[::1]" ? "::1" : url.hostname;
  if (host !== "localhost" && !loopback.includes(host)) throw new Error();
  const addresses = await lookup(host, { all: true });
  if (!addresses.length || addresses.some(a => !loopback.includes(a.address))) throw new Error();
  // Fijar la dirección local para todo el recorrido. Sin proxy ni seguimiento de redirecciones.
  const secure = url.protocol === "https:";
  const send = secure ? https : http;
  return (operation: Operation, cookie = "", body?: string, onHeaders?: (headers: Headers) => void) => new Promise<Response>((resolve, reject) => {
    const post = operation !== "session";
    const req = send({
      hostname: addresses[0].address, port: url.port || (secure ? 443 : 80),
      ...(secure && host === "localhost" ? { servername: host } : {}),
      path: "/api/auth/" + operation, method: post ? "POST" : "GET",
      agent: false, signal: AbortSignal.timeout(15000),
      headers: {
        host: url.host, ...(post ? { origin } : {}), ...(cookie ? { cookie } : {}),
        ...(body ? { "content-type": "application/json", "content-length": Buffer.byteLength(body) } : {}),
      },
    }, res => {
      const headers = new Headers();
      for (const value of res.headers["set-cookie"] ?? []) headers.append("set-cookie", value);
      for (const key of ["cache-control", "retry-after", "content-type"]) {
        const value = res.headers[key];
        if (typeof value === "string") headers.set(key, value);
      }
      // Si la respuesta se corta tras emitir la cookie, aún podemos intentar cerrar.
      res.on("error", reject);
      try {
        onHeaders?.(headers);
      } catch {
        res.destroy();
        reject(new Error());
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > 65536) res.destroy(new Error());
        else chunks.push(chunk);
      });
      res.on("end", () => {
        try {
          resolve(new Response(Buffer.concat(chunks), { status: res.statusCode, headers }));
        } catch { reject(new Error()); }
      });
    });
    req.on("error", reject);
    req.end(body);
  });
}

function sessionCookie(headers: Headers, origin: string) {
  const name = getCookies({ baseURL: origin }).sessionToken.name;
  const values = headers.getSetCookie().map(item => parseSetCookieHeader(item).get(name))
    .filter(value => value !== undefined);
  if (!values.length) return undefined;
  const [item] = values;
  if (values.length !== 1 || item.domain || item.path !== "/" ||
      Boolean(item.secure) !== origin.startsWith("https://")) throw new Error();
  const expired = item["max-age"] !== undefined ? item["max-age"] <= 0 :
    item.expires !== undefined && item.expires.getTime() <= Date.now();
  if (expired) return "";
  if (!item.value || !item.httponly || item.samesite !== "lax") throw new Error();
  return name + "=" + encodeURIComponent(item.value);
}

export async function verifyAuth(
  args: string[], input: NodeJS.ReadStream, output: NodeJS.WriteStream, prepare: () => Promise<Target>,
) {
  const print = (message: string) => output.write(message + "\n");
  let stage = "entorno DEV o servidor local";
  let uncertain = false;
  let cookie = "";
  let closing = false;
  let interrupted = false;
  const interrupt = () => { interrupted = true; };

  async function data(response: Response) {
    if (response.status === 429) {
      const delay = response.headers.get("retry-after");
      print(delay && /^\d{1,9}$/.test(delay) ? "Límite alcanzado. Espere " + delay + " segundos." : "Límite alcanzado.");
    }
    if (response.status !== 200 || response.headers.get("cache-control") !== "no-store" ||
        !response.headers.get("content-type")?.startsWith("application/json")) throw new Error();
    const result = await response.json();
    if (result?.ok !== true || !result.data) throw new Error();
    return result.data;
  }

  try {
    if (args.length || !input.isTTY || !output.isTTY || typeof input.setRawMode !== "function") {
      print("Se requiere una terminal interactiva sin argumentos.");
      return 1;
    }
    const { origin, confirm } = await prepare();
    const send = await localClient(origin);
    async function session(value = "") {
      const response = await send("session", value);
      const state = await data(response);
      if (response.headers.has("set-cookie")) throw new Error();
      return state;
    }
    async function anonymous(value = "") {
      if ((await session(value)).status !== "UNAUTHENTICATED") throw new Error();
    }
    await anonymous();
    const admin = await confirm();
    print("DEV local verificado. Sin sesión inicial.");
    stage = "entrada interactiva";
    const login = await withPrivateInput(input, output, async line => {
      const email = await line("Correo (oculto): ", true);
      const password = await line("Contraseña definitiva (oculta): ", true);
      return signInSchema.parse({ email, password });
    });
    if (login.email !== admin.email) throw new Error();

    async function close() {
      closing = true;
      const response = await send("sign-out", cookie);
      if ((await data(response)).authenticated !== false || sessionCookie(response.headers, origin) !== "") throw new Error();
      cookie = "";
    }

    process.on("SIGINT", interrupt);
    process.on("SIGTERM", interrupt);
    try {
      stage = "inicio de sesión";
      uncertain = true;
      const request = send("sign-in", "", JSON.stringify(login), headers => {
        cookie = sessionCookie(headers, origin) ?? "";
      });
      login.password = "";
      const response = await request;
      if (!cookie && [400, 401, 403, 413, 415, 429].includes(response.status)) uncertain = false;
      if (response.status === 401) print("Autenticación rechazada.");
      if ((await data(response)).authenticated !== true || !cookie) throw new Error();
      if (interrupted) throw cancelled;

      stage = "identidad y permisos";
      const state = await session(cookie);
      const codes = permissionCatalog.map(entry => entry.code);
      if (state.status !== "AUTHENTICATED" || state.user?.id !== admin.id || state.user.email !== admin.email ||
          !Array.isArray(state.permissions) || state.permissions.length !== codes.length ||
          !codes.every(code => state.permissions.includes(code))) throw new Error();
      print("Identidad verificada. Permisos reconocidos: " + codes.length + ".");
      if (interrupted) throw cancelled;

      stage = "cierre de sesión";
      const previous = cookie;
      await close();
      stage = "comprobación posterior al cierre";
      await anonymous();
      await anonymous(previous);
      uncertain = false;
      if (interrupted) throw cancelled;
      print("Cierre comprobado. La cookie anterior ya no permite acceso.");
      print("Validación HTTP satisfactoria. Pendiente la comprobación persistente.");
      return 0;
    } finally {
      if (cookie && !closing) {
        print("Intentando cierre controlado.");
        try { await close(); } catch { print("Cierre no confirmado."); }
      }
      process.off("SIGINT", interrupt);
      process.off("SIGTERM", interrupt);
      cookie = "";
    }
  } catch (error) {
    const cancel = error === cancelled || interrupted;
    print(cancel ? "Validación cancelada." : "Validación fallida en " + stage + ".");
    if (uncertain) print("Resultado incierto. Se requiere verificación persistente antes de repetir.");
    return cancel ? 130 : 1;
  }
}
