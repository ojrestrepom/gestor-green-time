import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "../src/server/db/schema";
import { initializeCatalogs } from "../src/server/services/catalog-init.service";
import { withLocalDatabase } from "./lib/local-db";

withLocalDatabase("DEV", client => initializeCatalogs(drizzle(client, { schema })))
  .then(({ addedUnits, addedCurrencies }) => {
    console.log(`DEV | Unidades nuevas: ${addedUnits}. Monedas nuevas: ${addedCurrencies}.`);
  })
  .catch(() => {
    console.error("No se pudo inicializar DEV. Comprueba el destino, las migraciones y posibles códigos ocupados.");
    process.exitCode = 1;
  });
