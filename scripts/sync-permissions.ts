import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "../src/server/db/schema";
import { ReservedRoleConflict, syncPermissions } from "../src/server/services/permission.service";
import { withLocalDatabase } from "./lib/local-db";

withLocalDatabase("DEV", async client => {
  try {
    return await syncPermissions(drizzle(client, { schema }));
  } catch (error) {
    if (error instanceof ReservedRoleConflict) return error;
    throw error;
  }
}).then(result => {
  if (result instanceof ReservedRoleConflict) throw result;
  const { inserted, updated, unchanged, obsolete, role, assignments } = result;
  const states = { created: "creado", updated: "actualizado", unchanged: "sin cambios" };
  console.log(
    `DEV | Permisos: ${inserted} nuevos, ${updated} actualizados, ${unchanged} sin cambios.`,
    `SYSTEM_ADMIN: ${states[role.status]}.`,
    `Asignaciones: ${assignments.added} nuevas, ${assignments.retained} conservadas.`,
    `Obsoletos: ${JSON.stringify(obsolete)}`,
  );
}).catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
