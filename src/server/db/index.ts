import "server-only";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getDatabaseUrl } from "@/server/env";
import * as schema from "./schema";

const globalDb = globalThis as typeof globalThis & { greenTimePool?: Pool };

// pg abre conexiones solo cuando se solicita un cliente o se ejecuta una consulta.
const pool = globalDb.greenTimePool ?? new Pool({ connectionString: getDatabaseUrl() });

if (process.env.NODE_ENV === "development") {
  globalDb.greenTimePool = pool;
}

export const db = drizzle(pool, { schema });
