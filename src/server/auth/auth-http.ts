import "server-only";

import { APIError } from "better-auth/api";
import { ERROR_STATUS } from "../../constants/error.constants";
import { apiSuccess, parseJson } from "../api/api-response";
import { handleApiError } from "../api/handle-api-error";
import { getBetterAuthUrl } from "../env";
import { AppError } from "../errors/app-error";
import { RateLimitError } from "./rate-limit";

const defaultMaxBytes = 8192;

export function rejectCrossSite(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site?.split(",").some(value => value.trim().toLowerCase() === "cross-site")) {
    throw new AppError("Origen no permitido.", ERROR_STATUS.FORBIDDEN, "FORBIDDEN");
  }
}

export function requireAuthOrigin(request: Request, env: NodeJS.Dict<string> = process.env) {
  rejectCrossSite(request);
  if (request.headers.get("origin") !== getBetterAuthUrl(env)) {
    throw new AppError("Origen no permitido.", ERROR_STATUS.FORBIDDEN, "FORBIDDEN");
  }
}

export function publicSession(
  access: import("./session").SessionAccess,
  profile?: { id: string; firstName: string; lastName: string; email: string },
  permissions?: readonly string[],
) {
  if (access.status !== "AUTHENTICATED") return { status: access.status };
  if (!profile || profile.id !== access.userId || !permissions) throw new Error("Perfil no confirmado.");
  const { id, firstName, lastName, email } = profile;
  return { status: access.status, user: { id, firstName, lastName, email }, permissions };
}

export function signInError(error: unknown) {
  if (error instanceof APIError && error.statusCode === 401 && error.body?.code === "INVALID_EMAIL_OR_PASSWORD") {
    return new AppError("Correo o contraseña incorrectos.", 401, "UNAUTHORIZED");
  }
  return error;
}

export function appendAuthCookies(response: Response, headers: Headers, names: readonly string[]) {
  for (const value of headers.getSetCookie()) {
    if (names.includes(value.split("=", 1)[0])) response.headers.append("Set-Cookie", value);
  }
  return response;
}

function tooLarge() {
  return new AppError("El cuerpo de la solicitud es demasiado grande.",
    ERROR_STATUS.PAYLOAD_TOO_LARGE, "PAYLOAD_TOO_LARGE");
}

function invalidJson() {
  return new AppError("El cuerpo de la solicitud no contiene JSON válido.", ERROR_STATUS.INVALID_JSON, "INVALID_JSON");
}

export async function readAuthJson(request: Request, maxBytes = defaultMaxBytes): Promise<unknown> {
  const type = request.headers.get("content-type") ?? "";
  const encoding = request.headers.get("content-encoding");
  if (!/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i.test(type) ||
      (encoding !== null && encoding.toLowerCase() !== "identity")) {
    throw new AppError("Tipo o codificación de contenido no admitidos.",
      ERROR_STATUS.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_MEDIA_TYPE");
  }
  const length = request.headers.get("content-length");
  if (length !== null && !/^\d+$/.test(length)) throw invalidJson();
  if (Number(length) > maxBytes) {
    void request.body?.cancel().catch(() => {});
    throw tooLarge();
  }
  if (!request.body || request.body.locked || request.bodyUsed) throw invalidJson();
  const reader = request.body.getReader();
  const bytes = new Uint8Array(maxBytes);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > maxBytes - size) {
        void reader.cancel().catch(() => {});
        throw tooLarge();
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
    if (length !== null && Number(length) !== size) throw invalidJson();
    return parseJson(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
  } catch (error) {
    if (error instanceof AppError && error.code === "PAYLOAD_TOO_LARGE") throw tooLarge();
    // Ni el error del stream ni SyntaxError deben conservar fragmentos del cuerpo.
    throw invalidJson();
  } finally {
    reader.releaseLock();
  }
}

function noStore(response: Response) {
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export function authSuccess<T>(data: T) {
  return noStore(apiSuccess(data));
}

export function authError(error: unknown) {
  const response = noStore(handleApiError(error));
  if (process.env.GREEN_TIME_ENV === "PROD" && [401, 403, 429].includes(response.status)) {
    console.warn(JSON.stringify({ event: "access-rejected", status: response.status, at: new Date().toISOString() }));
  }
  if (error instanceof RateLimitError) response.headers.set("Retry-After", String(error.retryAfter));
  return response;
}
