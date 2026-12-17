import type { ZodError } from "zod";
import { ERROR_STATUS } from "@/constants/error.constants";
import { VALIDATION_MESSAGES } from "@/validators/common.validation";
import { AppError } from "./app-error";

const PUBLIC_MESSAGES = new Set<string>(Object.values(VALIDATION_MESSAGES));

export function handleValidationError(error: ZodError): AppError {
  const details = error.issues.map(({ path, message }) => ({
    field: path.join("."),
    // Los mensajes arbitrarios de Zod pueden incluir datos recibidos.
    message: PUBLIC_MESSAGES.has(message) ? message : "El valor proporcionado no es válido.",
  }));

  return new AppError(
    "La información proporcionada no es válida.",
    ERROR_STATUS.VALIDATION_ERROR,
    "VALIDATION_ERROR",
    details,
  );
}
