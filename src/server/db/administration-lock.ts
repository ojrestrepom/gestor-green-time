import { sql } from "drizzle-orm";
import { NodePgTransaction, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type * as schema from "./schema";

export type AdministrationTransaction = Parameters<Parameters<NodePgDatabase<typeof schema>["transaction"]>[0]>[0];

export async function acquireAdministrationLock(tx: AdministrationTransaction, mode: "exclusive" | "shared" = "exclusive") {
  if (!(tx instanceof NodePgTransaction)) throw new TypeError("Se requiere una transacción administrativa.");
  await tx.execute(mode === "shared" ? sql`select pg_advisory_xact_lock_shared(1196708436, 253)`
    : sql`select pg_advisory_xact_lock(1196708436, 253)`);
}
