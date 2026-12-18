import { createRequire, type ResolveHook } from "node:module";
import { parseEnv } from "node:util";
import { Pool } from "pg";
import { readLocalEnvironment } from "../../scripts/lib/local-db";
import { getTestAuthEnvironment, parseTestConfig, verifyTestIdentity } from "../../scripts/lib/test-db";

// El proceso aislado de node:test necesita React ordinario para next/navigation.
const load = createRequire(import.meta.url);
const { registerHooks } = load("node:module") as { registerHooks(options: { resolve: ResolveHook }): void };
if (process.env.NODE_TEST_CONTEXT) registerHooks({
  resolve(specifier, context, next) {
    return next(specifier, specifier === "server-only" ? { ...context, conditions: ["react-server"] } : context);
  },
});

export async function prepare(origin: string) {
  const contents = readLocalEnvironment("TEST");
  const config = parseTestConfig(contents);
  const env = { ...getTestAuthEnvironment(), BETTER_AUTH_URL: origin, DATABASE_URL: parseEnv(contents).DATABASE_URL! };
  Object.assign(process.env, env);
  const pool = new Pool({ ...config, max: 6, options: config.options + " -c lock_timeout=1500 -c statement_timeout=10000" });
  try {
    const result = await pool.query(`select current_database() as database, current_user as username,
      session_user, current_schema() as schema, current_setting('search_path') as search_path`);
    verifyTestIdentity(result.rows[0]);
    Object.assign(globalThis, { greenTimePool: pool });
    return { pool, env };
  } catch {
    await pool.end();
    throw new Error("Conexión TEST no autorizada.");
  }
}
