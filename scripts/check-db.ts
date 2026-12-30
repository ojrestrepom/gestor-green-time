import { loadEnvConfig } from "@next/env";
import { connection, targetOf, verifyConnection } from "../src/server/deployment";
import { Pool } from "pg";
import { DatabaseConfigError, getDatabaseUrl } from "../src/server/env";

async function checkDatabase() {
  loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
  if (targetOf(process.env) !== "DEV") throw new Error();
  const pool = new Pool({
    ...connection(getDatabaseUrl(), "DEV"),
    onConnect: client => verifyConnection(client, "DEV"),
    connectionTimeoutMillis: 5000,
    max: 1,
  });

  try {
    const { rows } = await pool.query(`
      SELECT current_database() AS database,
             current_user AS username,
             current_setting('server_version') AS version
    `);
    const { database, username, version } = rows[0];
    console.log(`PostgreSQL ${version} | Base de datos: ${database} | Usuario: ${username}`);
  } finally {
    await pool.end();
  }
}

checkDatabase().catch((error: unknown) => {
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  const reasons: Record<string, string> = {
    "28P01": "Autenticación rechazada.",
    "42501": "Permisos insuficientes.",
    "3D000": "La base de datos no existe.",
    ECONNREFUSED: "El servidor rechazó la conexión.",
  };
  const reason = error instanceof DatabaseConfigError
    ? error.message
    : typeof code === "string" ? reasons[code] : undefined;
  console.error(
    "Falló la comprobación de PostgreSQL.",
    reason ?? "Revise las credenciales y la disponibilidad del servidor.",
  );
  process.exitCode = 1;
});
