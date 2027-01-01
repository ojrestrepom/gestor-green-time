import { DatabaseError } from "pg";
import { ERROR_STATUS, MAX_ERROR_CAUSES, SERVER_MESSAGES } from "@/constants/error.constants";
import { AppError } from "./app-error";

function classify(code: string | undefined) {
  switch (code) {
    case "23505":
    case "23503":
      return "CONFLICT";
    case "40001":
    case "40P01":
      return "SERVICE_UNAVAILABLE";
    case "23502":
    case "23514":
    default:
      return "INTERNAL_SERVER_ERROR";
  }
}

// Solo un DatabaseError de pg acredita el origen, incluso dentro de DrizzleQueryError.
export function handleDatabaseError(error: unknown): AppError | undefined {
  const visited = new Set<Error>();
  let current = error;
  while (current instanceof Error && visited.size <= MAX_ERROR_CAUSES) {
    if (visited.has(current)) return undefined;
    visited.add(current);
    if (current instanceof DatabaseError) {
      if (current.code === "23514" && (current.constraint === "inv_history_guard" || current.constraint === "inv_stock_guard")) {
        const message = current.constraint === "inv_stock_guard"
          ? "Traslada o retira las existencias antes de desactivar el registro."
          : "El historial de inventario impide modificar esta configuración.";
        return new AppError(message, 409, "CONFLICT", undefined, { cause: error });
      }
      const code = classify(current.code);
      const message = code === "CONFLICT"
        ? "La operación entra en conflicto con los datos existentes."
        : SERVER_MESSAGES[code];

      return new AppError(message, ERROR_STATUS[code], code, undefined, { cause: error });
    }
    current = current.cause;
  }
  return undefined;
}
