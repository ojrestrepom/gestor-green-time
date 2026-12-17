import "server-only";

import { randomBytes } from "node:crypto";

export const temporaryPasswordLifetimeMs = 24 * 60 * 60 * 1000;

export function generateTemporaryPassword(): string {
  return randomBytes(18).toString("base64url");
}
