import "server-only";

import { db } from "../db";
import { createAuthConfig } from "./auth.config";

// Solo opciones hasta contrastar el esquema y aplicar la primera migración.
export function getPublicAuthConfig() {
  return createAuthConfig(db, "public");
}
