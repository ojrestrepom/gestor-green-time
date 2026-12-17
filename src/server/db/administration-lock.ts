import { sql } from "drizzle-orm";
import { NodePgTransaction, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type * as schema from "./schema";

export type AdministrationTransaction = Parameters<Parameters<NodePgDatabase<typeof schema>["transaction"]>[0]>[0];

export async function acquireAdministrationLock(tx: AdministrationTransaction) {
  if (!(tx instanceof NodePgTransaction)) throw new TypeError("Se requiere una transacción administrativa.");
  await tx.execute(sql`select pg_advisory_xact_lock(1196708436, 253)`);
}
