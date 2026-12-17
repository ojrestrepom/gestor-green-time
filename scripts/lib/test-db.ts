import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { Client } from "pg";

const database = "green_time_test";
const user = "green_time_test_app";

export function parseTestConfig(contents: string) {
  try {
    const value = parseEnv(contents).DATABASE_URL;
    if (!value || /[?#\s\\]/.test(value)) throw new Error();
    const url = new URL(value);
    if (
      !/^postgres(?:ql)?:\/\//i.test(value) ||
      url.hostname !== "localhost" || url.port !== "5432" ||
      url.pathname !== "/" + database || url.username !== user ||
      !url.password
    ) throw new Error();

    return {
      host: "localhost", port: 5432, database, user,
      password: decodeURIComponent(url.password),
      options: "-c search_path=public",
      connectionTimeoutMillis: 5000,
    };
  } catch {
    throw new Error("DATABASE_URL ausente o no autorizada en .env.test.local.");
  }
}

function readTestEnvironment() {
  let contents: string;
  try {
    contents = readFileSync(".env.test.local", "utf8");
  } catch {
    throw new Error("No se pudo leer .env.test.local.");
  }
  return contents;
}

export function getTestAuthEnvironment() {
  // La lista de rotación heredada tendría prioridad sobre el secreto explícito.
  if (process.env.BETTER_AUTH_SECRETS) throw new Error("Lista de secretos heredada incompatible con TEST.");
  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL } = parseEnv(readTestEnvironment());
  if (!BETTER_AUTH_SECRET || !BETTER_AUTH_URL) {
    throw new Error("Configuración de Better Auth incompleta en TEST.");
  }
  return { BETTER_AUTH_SECRET, BETTER_AUTH_URL };
}

type Identity = {
  database: string;
  username: string;
  session_user: string;
  schema: string;
  search_path: string;
  version: string;
};

export function verifyTestIdentity(row: Identity) {
  if (
    row?.database !== database || row.username !== user ||
    row.session_user !== user || row.schema !== "public" ||
    row.search_path !== "public"
  ) throw new Error("Identidad o search_path de TEST no autorizados.");
}

export async function withTestDatabase<T>(
  operation: (client: Client, identity: Identity) => Promise<T>,
) {
  const config = parseTestConfig(readTestEnvironment());
  let failure = "No se pudo conectar a PostgreSQL de pruebas.";
  let client: Client | undefined;
  try {
    client = new Client(config);
    await client.connect();
    failure = "No se pudo verificar la identidad o el search_path de TEST.";
    const { rows } = await client.query<Identity>(`
      SELECT current_database() AS database, current_user AS username,
             session_user, current_schema() AS schema,
             current_setting('search_path') AS search_path,
             current_setting('server_version') AS version
    `);
    verifyTestIdentity(rows[0]);
    failure = "Falló la operación protegida en TEST.";
    return await operation(client, rows[0]);
  } catch {
    throw new Error(failure);
  } finally {
    await client?.end().catch(() => {
      throw new Error("Falló el cierre de la conexión de TEST.");
    });
  }
}
