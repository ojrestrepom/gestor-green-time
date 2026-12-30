import { readFileSync } from "node:fs";
import { open, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { storageRoot } from "../src/server/storage/product-files";
import { parseEnv } from "node:util";
import { Client } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { sql } from "drizzle-orm";
import { checkProduction, connection, targetOf, verifyConnection } from "../src/server/deployment";
import * as schema from "../src/server/db/schema";
import { bootstrapAdmin, checkBootstrapAvailability, verifySchema } from "../src/server/services/bootstrap.service";
import { syncPermissions } from "../src/server/services/permission.service";
import { initializeCatalogs } from "../src/server/services/catalog-init.service";
import { cleanExpiredAuthLimits } from "../src/server/auth/rate-limit";
import { runBootstrapTerminal } from "./lib/bootstrap-terminal";

// Solo nombres de etapas definidos por el programa. Nunca registrar excepciones ni entradas.
let stage = "SELECTOR";
function mark(value: string) { stage = value; }

function config(name: "owner" | "app") {
  mark(name === "owner" ? "CONFIG-OWNER" : "CONFIG-APP");
  const env = parseEnv(readFileSync("C:/GreenTime/config/" + name + ".env", "utf8"));
  if (targetOf(env) !== "PROD") throw new Error();
  if (name === "app") checkProduction(env);
  return env;
}

async function main() {
  const [flag, action, ...rest] = process.argv.slice(2);
  if (flag !== "--prod" || rest.length || process.platform !== "win32" || process.env.NODE_TEST_CONTEXT ||
      process.env.GREEN_TIME_HTTP_TEST || process.env.BETTER_AUTH_SECRETS ||
      !["migrate", "initialize", "admin", "admin-check", "check", "sync", "clean"].includes(action)) throw new Error();
  Object.assign(process.env, { NODE_ENV: "production" });
  const maintenance = action !== "check" && action !== "clean";
  const env = config(maintenance ? "owner" : "app");
  mark("DATABASE-URL");
  const client = new Client(connection(env.DATABASE_URL ?? "", "PROD", maintenance));
  mark("CONNECT");
  await client.connect();
  try {
    mark("IDENTITY-PRIVILEGES");
    await verifyConnection(client, "PROD", maintenance);
    const db = drizzle(client, { schema });
    if (action === "check") {
      mark("STORAGE");
      const root = await storageRoot(db, env);
      const path = join(root, ".check-" + randomUUID());
      const probe = await open(path, "wx");
      await probe.close();
      await unlink(path);
    }
    if (!maintenance) {
      if (action === "clean") {
        mark("CLEAN");
        await client.query("delete from sessions where expires_at <= now()");
        await client.query("delete from verifications where expires_at <= now()");
        let cursor: string | null = "";
        do { cursor = (await cleanExpiredAuthLimits(db, cursor)).cursor; } while (cursor);
        // Better Auth registra la última petición en ms. Margen superior a sus ventanas activas.
        await client.query("delete from rate_limits where position('|' in key)>0 and last_request < extract(epoch from now()-interval '2 days')*1000");
      }
      return 0;
    }
    if (action === "admin-check") {
      const settings = config("app");
      mark("READ-ONLY");
      await client.query("begin isolation level repeatable read read only");
      try {
        await checkBootstrapAvailability(db, settings, "PROD", mark);
      } finally {
        await client.query("rollback");
      }
      console.log("PROD · Comprobación previa satisfactoria. No se creó ninguna cuenta.");
      return 0;
    }
    mark("LOCK");
    await client.query("select pg_advisory_lock(1196708436, 254)");
    if (action === "migrate") {
      mark("MIGRATION-HISTORY");
      const expected = readMigrationFiles({ migrationsFolder: "./drizzle" });
      if ((await client.query("select to_regclass('drizzle.__drizzle_migrations') as history")).rows[0].history) {
        const { rows } = await client.query("select hash, created_at from drizzle.__drizzle_migrations order by id");
        if (rows.some((r, i) => expected[i]?.hash !== r.hash || expected[i].folderMillis !== Number(r.created_at))) throw new Error();
      }
      mark("MIGRATE");
      await migrate(db, { migrationsFolder: "./drizzle" });
      mark("SCHEMA");
      await verifySchema(db);
      mark("GRANTS");
      await db.transaction(async tx => {
        await tx.execute(sql.raw(readFileSync("deploy/grants.sql", "utf8")));
      });
      return 0;
    }
    mark("SCHEMA");
    await verifySchema(db);
    if (action === "admin") {
      const settings = config("app");
      mark("TERMINAL");
      // Esperar también la entrada y el COMMIT antes de cerrar la conexión en finally.
      return await runBootstrapTerminal([], process.stdin, process.stdout,
        async () => {
          await checkBootstrapAvailability(db, settings, "PROD", mark);
          mark("ADMIN-INPUT");
        },
        input => {
          mark("ADMIN-TRANSACTION");
          return bootstrapAdmin(db, settings, "PROD", input);
        }, "PROD");
    }
    if (action === "sync") {
      mark("SYNC");
      await syncPermissions(db);
      return 0;
    }
    mark("INITIALIZE");
    await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(1196708436, 253)`);
      for (const table of Object.values(schema)) {
        if (await tx.$count(table)) throw new Error();
      }
      await syncPermissions(tx);
      await initializeCatalogs(tx);
      const [base] = (await tx.execute(sql`select code from currencies where is_base`)).rows;
      if (await tx.$count(schema.permissions) !== 26 || await tx.$count(schema.rolePermissions) !== 26 ||
          await tx.$count(schema.roles) !== 1 || await tx.$count(schema.unitsOfMeasure) !== 10 ||
          await tx.$count(schema.currencies) !== 3 || base?.code !== "COP") throw new Error();
    });
    return 0;
  } finally {
    await client.end();
  }
}

main().then(code => {
  if (!code) console.log("PROD · Operación completada.");
  if (code === 1) console.error(`PROD · Etapa fallida [${stage}].`);
  process.exitCode = code;
}).catch(() => {
  console.error(`PROD · Operación no confirmada [${stage}]. Verifique el estado antes de repetir.`);
  process.exitCode = 1;
});
