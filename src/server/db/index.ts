import "server-only";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getDatabaseUrl } from "@/server/env";
import { checkProduction, connection, targetOf, verifyConnection } from "../deployment";
import * as schema from "./schema";

const globalDb = globalThis as typeof globalThis & { greenTimePool?: Pool };

// pg abre conexiones solo cuando se solicita un cliente o se ejecuta una consulta.
const target = targetOf(process.env);
if (target === "PROD") checkProduction(process.env);
const pool = (target !== "PROD" && globalDb.greenTimePool) || new Pool({
  ...connection(getDatabaseUrl(), target),
  onConnect: client => verifyConnection(client, target),
});

if (process.env.NODE_ENV === "development") {
  globalDb.greenTimePool = pool;
}

export const db = drizzle(pool, { schema });
