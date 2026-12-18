import { ERROR_STATUS } from "@/constants/error.constants";
import { AppError } from "@/server/errors/app-error";
import type { ApiSuccess } from "@/types/api.types";

type SuccessResponse<T> = Omit<Response, "json"> & { json(): Promise<ApiSuccess<T>> };

export function apiSuccess(): SuccessResponse<null>;
export function apiSuccess<T>(data: T, status?: number): SuccessResponse<T extends undefined ? null : T>;
export function apiSuccess<T>(data?: T, status = 200): Response {
  if (!Number.isInteger(status) || status < 200 || status >= 300 || status === 204 || status === 205) {
    throw new RangeError("Estado HTTP incompatible con una respuesta JSON exitosa.");
  }

  const body: ApiSuccess<T | null> = { ok: true, data: data ?? null };
  return Response.json(body, { status });
}

export async function readJson(request: Request): Promise<unknown> {
  return parseJson(await request.text());
}

export function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch (cause) {
    if (!(cause instanceof SyntaxError)) throw cause;
    throw new AppError(
      "El cuerpo de la solicitud no contiene JSON válido.",
      ERROR_STATUS.INVALID_JSON,
      "INVALID_JSON",
      undefined,
      { cause },
    );
  }
}
