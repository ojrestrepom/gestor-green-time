import "server-only";
import { eq, sql } from "drizzle-orm";
import { AUDIT_ACTIONS as A } from "@/constants/audit.constants";
import type { SessionDb } from "../auth/session";
import { acquireAdministrationLock } from "../db/administration-lock";
import { currencies, unitsOfMeasure } from "../db/schema";
import { auditCatalog } from "./catalog.service";

const units = [
  ["UN", "Unidad", "un", "COUNT"], ["KG", "Kilogramo", "kg", "MASS"],
  ["G", "Gramo", "g", "MASS"], ["M", "Metro", "m", "LENGTH"],
  ["CM", "Centímetro", "cm", "LENGTH"], ["MM", "Milímetro", "mm", "LENGTH"],
  ["M2", "Metro cuadrado", "m²", "AREA"], ["M3", "Metro cúbico", "m³", "VOLUME"],
  ["L", "Litro", "L", "VOLUME"], ["H", "Hora", "h", "TIME"],
] as const;
const money = [["COP", "Peso colombiano", "$"], ["USD", "Dólar estadounidense", "US$"], ["EUR", "Euro", "€"]] as const;

export async function initializeCatalogs(db: SessionDb) {
  return db.transaction(async tx => {
    await acquireAdministrationLock(tx);
    let addedUnits = 0, addedCurrencies = 0;
    for (const [code, name, symbol, magnitude] of units) {
      if (await tx.$count(unitsOfMeasure, eq(unitsOfMeasure.seedKey, code))) continue;
      if (await tx.$count(unitsOfMeasure, sql`upper(${unitsOfMeasure.code}) = ${code}`)) {
        throw new Error("Código de unidad ocupado.");
      }
      const [row] = await tx.insert(unitsOfMeasure).values({
        code, name, symbol, magnitude, allowsFractions: magnitude !== "COUNT", seedKey: code,
      }).returning();
      await auditCatalog(tx, null, "units-of-measure", A.CATALOGS_INITIALIZED, row);
      addedUnits++;
    }
    const base = await tx.$count(currencies, eq(currencies.isBase, true));
    for (const [code, name, symbol] of money) {
      if (await tx.$count(currencies, eq(currencies.seedKey, code))) continue;
      if (await tx.$count(currencies, eq(currencies.code, code))) throw new Error("Código de moneda ocupado.");
      const [row] = await tx.insert(currencies).values({
        code, name, symbol, decimalPlaces: 2, seedKey: code, isBase: !base && code === "COP",
      }).returning();
      await auditCatalog(tx, null, "currencies", A.CATALOGS_INITIALIZED, row);
      addedCurrencies++;
    }
    if (await tx.$count(currencies, eq(currencies.isBase, true)) !== 1) throw new Error("Falta moneda base.");
    return { addedUnits, addedCurrencies };
  });
}
