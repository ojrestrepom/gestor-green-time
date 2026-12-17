import type { ErrorDetail } from "@/types/api.types";

export class AppError extends Error {
  readonly name = "AppError";

  constructor(
    message: string,
    readonly statusCode: number,
    readonly code: string,
    readonly details?: ErrorDetail[],
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
