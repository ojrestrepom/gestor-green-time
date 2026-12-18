import { z } from "zod";
import { ERROR_STATUS, type ErrorCode } from "@/constants/error.constants";
import { isPermissionCode } from "@/constants/permissions";
import type { ApiFailure } from "@/types/api.types";
import type { ChangePasswordInput } from "@/validators/password.validation";
import type { SignInInput } from "@/validators/auth.validation";

const sessionSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("UNAUTHENTICATED") }),
  z.strictObject({ status: z.literal("DENIED") }),
  z.strictObject({ status: z.literal("PASSWORD_CHANGE_REQUIRED") }),
  z.strictObject({
    status: z.literal("AUTHENTICATED"),
    user: z.strictObject({
      id: z.uuid(), firstName: z.string().trim().min(1),
      lastName: z.string().trim().min(1), email: z.email(),
    }),
    permissions: z.array(z.string().refine(isPermissionCode))
      .refine(items => new Set(items).size === items.length),
  }),
]);

export type LoginErrors = Partial<Record<keyof SignInInput, string>>;
export type AuthFailure = {
  ok: false;
  message: string;
  fields?: LoginErrors;
  uncertain: boolean;
  code?: ErrorCode;
  passwordField?: keyof ChangePasswordInput;
  retryAt?: number;
};

const failureSchema = z.strictObject({
  ok: z.literal(false),
  code: z.string().min(1),
  error: z.string().trim().min(1),
  details: z.array(z.strictObject({ field: z.string(), message: z.string().min(1) })).optional(),
});

const messages = {
  BAD_REQUEST: "No se pudo procesar la solicitud.",
  INVALID_JSON: "No se pudo procesar la solicitud.",
  VALIDATION_ERROR: "Revisa los datos ingresados.",
  UNAUTHORIZED: "Correo electrónico o contraseña incorrectos.",
  FORBIDDEN: "Acceso no permitido.",
  PAYLOAD_TOO_LARGE: "Los datos exceden el tamaño permitido.",
  UNSUPPORTED_MEDIA_TYPE: "No se pudo procesar la solicitud.",
  RATE_LIMIT_EXCEEDED: "Demasiadas solicitudes. Intente nuevamente más tarde.",
  INTERNAL_SERVER_ERROR: "El servicio no está disponible temporalmente.",
  SERVICE_UNAVAILABLE: "El servicio no está disponible temporalmente.",
} satisfies Partial<Record<ErrorCode, string>>;

function retryDelay(value: string | null) {
  if (!value) return;
  if (/^\d+$/.test(value)) {
    const seconds = Number(value);
    return Number.isSafeInteger(seconds) ? seconds : undefined;
  }
  // Convertir las dos formas históricas de HTTP-date a IMF-fixdate (GMT).
  let date = value;
  const old = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\d{2})-(\w{3})-(\d{2}) (\d\d:\d\d:\d\d) GMT$/.exec(value);
  const ascii = /^(\w{3}) (\w{3}) ([ \d]\d) (\d\d:\d\d:\d\d) (\d{4})$/.exec(value);
  if (old) {
    const now = new Date().getUTCFullYear();
    const year = now + 50 - ((now + 50 - Number(old[4])) % 100);
    date = old[1].slice(0, 3) + ", " + old[2] + " " + old[3] + " " + year + " " + old[5] + " GMT";
  } else if (ascii) {
    date = ascii[1] + ", " + ascii[3].replace(" ", "0") + " " + ascii[2] + " " + ascii[5] + " " + ascii[4] + " GMT";
  }
  const timestamp = Date.parse(date);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toUTCString() !== date) return;
  const seconds = Math.ceil((timestamp - Date.now()) / 1000);
  return seconds > 0 ? seconds : undefined;
}

function uncertain(message = "La respuesta del servidor no es válida."): AuthFailure {
  return { ok: false, message, uncertain: true };
}

function translate(body: ApiFailure, response: Response, operation: Operation): AuthFailure {
  const login = operation === "sign-in";
  const change = operation === "change-password";
  const code = body.code;
  if (!Object.hasOwn(messages, code)) return uncertain();
  const key = code as keyof typeof messages;
  if (ERROR_STATUS[key] !== response.status || (key === "UNAUTHORIZED" && !login && !change)) return uncertain();
  let message: string = messages[key];
  let retryAt: number | undefined;
  let passwordField: keyof ChangePasswordInput | undefined;
  if (change && key === "VALIDATION_ERROR") {
    const field = body.details?.[0]?.field;
    if ((field === "newPassword" || field === "currentPassword") &&
        body.details?.every(detail => detail.field === field)) {
      passwordField = field;
      message = field === "newPassword" ? "Revisa la nueva contraseña." : "Revisa la contraseña actual.";
    } else {
      message = "Comprueba la contraseña actual y elige una nueva que sea diferente.";
    }
  }
  if (change && key === "UNAUTHORIZED") message = "Tu sesión ya no es válida. Inicia sesión nuevamente.";
  if (key === "RATE_LIMIT_EXCEEDED") {
    const seconds = retryDelay(response.headers.get("Retry-After"));
    if (seconds !== undefined && seconds >= 0) {
      retryAt = Date.now() + seconds * 1000;
      message = `Demasiadas solicitudes. Intente nuevamente en aproximadamente ${seconds} ${seconds === 1 ? "segundo" : "segundos"}.`;
    }
  }
  const fields: LoginErrors = {};
  if (login && key === "VALIDATION_ERROR") {
    for (const { field } of body.details ?? []) {
      if (field === "email") fields.email = "Revisa el correo electrónico.";
      if (field === "password") fields.password = "Revisa la contraseña.";
    }
  }
  return {
    ok: false, message, code: key, passwordField, retryAt,
    fields: fields.email || fields.password ? fields : undefined,
    uncertain: response.status >= 500,
  };
}

type Operation = "sign-in" | "session" | "sign-out" | "change-password";

async function request<T>(
  operation: Operation,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
  input?: SignInInput | ChangePasswordInput,
): Promise<{ ok: true; data: T } | AuthFailure> {
  try {
    const timeout = AbortSignal.timeout(20000);
    const response = await fetch(`/api/auth/${operation}`, {
      method: operation === "session" ? "GET" : "POST",
      mode: "same-origin",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      ...(input && {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      }),
    });
    if (response.redirected || response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return uncertain();
    }
    const body: unknown = await response.json();
    if (response.status === 200) {
      const result = z.strictObject({ ok: z.literal(true), data: schema }).safeParse(body);
      return result.success ? { ok: true, data: result.data.data } : uncertain();
    }
    const failure = failureSchema.safeParse(body);
    return failure.success ? translate(failure.data, response, operation) : uncertain();
  } catch (error) {
    return error instanceof SyntaxError ? uncertain() : uncertain("No fue posible comunicarse con el servidor.");
  }
}

export function signIn(input: SignInInput, signal?: AbortSignal) {
  return request("sign-in", z.strictObject({ authenticated: z.literal(true) }), signal, {
    email: input.email, password: input.password,
  });
}

export function changePassword(input: ChangePasswordInput, signal?: AbortSignal) {
  return request("change-password", z.strictObject({ reauthenticationRequired: z.literal(true) }), signal, {
    currentPassword: input.currentPassword, newPassword: input.newPassword,
  });
}

export function getSession(signal?: AbortSignal) {
  return request("session", sessionSchema, signal);
}

export function signOut(signal?: AbortSignal) {
  return request("sign-out", z.strictObject({ authenticated: z.literal(false) }), signal);
}
