import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { Client } from "pg";

const targets = {
  TEST: { database: "green_time_test", user: "green_time_test_app", file: ".env.test.local" },
  DEV: { database: "green_time_dev", user: "green_time_app", file: ".env.local" },
} as const;

type Target = keyof typeof targets;

export function parseLocalConfig(target: Target, contents: string) {
  const { database, user, file } = targets[target];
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
    throw new Error(`DATABASE_URL ausente o no autorizada en ${file}.`);
  }
}

export function readLocalEnvironment(target: Target) {
  const { file } = targets[target];
  try {
    return readFileSync(file, "utf8");
  } catch {
    throw new Error(`No se pudo leer ${file}.`);
  }
}

export type Identity = {
  database: string;
  username: string;
  session_user: string;
  schema: string;
  search_path: string;
  version: string;
};

export function verifyLocalIdentity(target: Target, row: Identity) {
  const { database, user } = targets[target];
  if (
    row?.database !== database || row.username !== user ||
    row.session_user !== user || row.schema !== "public" ||
    row.search_path !== "public"
  ) throw new Error(`Identidad o search_path de ${target} no autorizados.`);
}

export async function withLocalDatabase<T>(
  target: Target,
  operation: (client: Client, identity: Identity) => Promise<T>,
  contents = readLocalEnvironment(target),
) {
  const config = parseLocalConfig(target, contents);
  let failure = `No se pudo conectar a PostgreSQL de ${target}.`;
  let client: Client | undefined;
  try {
    client = new Client(config);
    await client.connect();
    failure = `No se pudo verificar la identidad o el search_path de ${target}.`;
    const { rows } = await client.query<Identity>(`
      SELECT current_database() AS database, current_user AS username,
             session_user, current_schema() AS schema,
             current_setting('search_path') AS search_path,
             current_setting('server_version') AS version
    `);
    verifyLocalIdentity(target, rows[0]);
    failure = `Falló la operación protegida en ${target}.`;
    return await operation(client, rows[0]);
  } catch {
    throw new Error(failure);
  } finally {
    await client?.end().catch(() => {
      throw new Error(`Falló el cierre de la conexión de ${target}.`);
    });
  }
}
