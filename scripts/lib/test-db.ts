import { parseEnv } from "node:util";
import type { Client } from "pg";
import {
  type Identity, parseLocalConfig, readLocalEnvironment, verifyLocalIdentity, withLocalDatabase,
} from "./local-db";

export const parseTestConfig = (contents: string) => parseLocalConfig("TEST", contents);
export const verifyTestIdentity = (row: Identity) => verifyLocalIdentity("TEST", row);

export function withTestDatabase<T>(operation: (client: Client, identity: Identity) => Promise<T>) {
  return withLocalDatabase("TEST", operation);
}

export function getTestAuthEnvironment() {
  // La lista de rotación heredada tendría prioridad sobre el secreto explícito.
  if (process.env.BETTER_AUTH_SECRETS) throw new Error("Lista de secretos heredada incompatible con TEST.");
  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL } = parseEnv(readLocalEnvironment("TEST"));
  if (!BETTER_AUTH_SECRET || !BETTER_AUTH_URL) {
    throw new Error("Configuración de Better Auth incompleta en TEST.");
  }
  return { BETTER_AUTH_SECRET, BETTER_AUTH_URL };
}
