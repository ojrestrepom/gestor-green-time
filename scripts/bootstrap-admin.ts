import { parseEnv } from "node:util";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "../src/server/db/schema";
import { bootstrapAdmin, checkBootstrapAvailability } from "../src/server/services/bootstrap.service";
import { runBootstrapTerminal } from "./lib/bootstrap-terminal";
import { readLocalEnvironment, withLocalDatabase } from "./lib/local-db";

async function main() {
  const contents = readLocalEnvironment("DEV");
  const { BETTER_AUTH_SECRET, BETTER_AUTH_URL } = parseEnv(contents);
  const env = { BETTER_AUTH_SECRET, BETTER_AUTH_URL };
  return runBootstrapTerminal(
    process.argv.slice(2), process.stdin, process.stdout,
    () => withLocalDatabase("DEV", client => checkBootstrapAvailability(drizzle(client, { schema }), env), contents),
    input => withLocalDatabase("DEV", client => bootstrapAdmin(drizzle(client, { schema }), env, "DEV", input), contents),
  );
}

main().then(code => {
  process.exitCode = code;
}).catch(() => {
  console.error("No se pudo completar la inicialización. Verifique el estado antes de repetir.");
  process.exitCode = 1;
});
