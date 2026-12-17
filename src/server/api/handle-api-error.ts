import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { ERROR_STATUS, MAX_ERROR_CAUSES, SERVER_MESSAGES } from "@/constants/error.constants";
import { AppError } from "@/server/errors/app-error";
import { handleDatabaseError } from "@/server/errors/database-error";
import { handleValidationError } from "@/server/errors/validation-error";
import type { ApiFailure } from "@/types/api.types";

function classify(error: unknown) {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) return handleValidationError(error);
  return handleDatabaseError(error);
}

export function handleApiError(error: unknown): Response {
  // Next recorre cause recursivamente sin detectar ciclos. Comprobar solo cadenas acotadas.
  let current = error;
  for (let depth = 0; depth <= MAX_ERROR_CAUSES; depth++) {
    if (!(current instanceof Error) || !("cause" in current)) {
      unstable_rethrow(error);
      break;
    }
    current = current.cause;
  }

  const failure = classify(error);
  const status = failure?.statusCode ?? ERROR_STATUS.INTERNAL_SERVER_ERROR;
  if (!failure || !Number.isInteger(status) || status < 400 || status >= 500) {
    const code = status === 503 ? "SERVICE_UNAVAILABLE" : "INTERNAL_SERVER_ERROR";
    const body: ApiFailure = { ok: false, error: SERVER_MESSAGES[code], code };
    return Response.json(body, { status: ERROR_STATUS[code] });
  }

  const body: ApiFailure = { ok: false, error: failure.message, code: failure.code };
  if (failure.details?.length) {
    body.details = failure.details.map(({ field, message }) => ({ field, message }));
  }
  return Response.json(body, { status });
}
