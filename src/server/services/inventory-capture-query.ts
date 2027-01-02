import "server-only";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import type { AdministrationTransaction as Tx } from "../db/administration-lock";
import { inventoryBalances as balances, inventoryUnits as units, inventorySerialNumbers as serials,
  products, unitsOfMeasure as measures } from "../db/schema";
import { inventoryProduct } from "./initial-inventory.service";

const refs = { ...inventoryProduct, balance:sql<string>`coalesce(${balances.quantity},0)::text`,
  balanceVersion:sql<number>`coalesce(${balances.version},0)` };

export function references(tx:Tx,locationId:string) {
  return tx.select(refs).from(products).innerJoin(measures,eq(measures.id,products.baseUnitId))
    .leftJoin(balances,and(eq(balances.productId,products.id),eq(balances.locationId,locationId)));
}

export async function captureProducts(tx:Tx,command:{locationId:string;search:string;productId?:string},includeWithdrawn:boolean) {
  const term = sql`upper(${command.search})`;
  const rows = await references(tx,command.locationId).where(and(eq(products.isActive,true),eq(products.tracksInventory,true),
    command.productId ? eq(products.id,command.productId):undefined,
    sql`(strpos(upper(${products.name}),${term})>0 or exists(select from product_codes pc
      where pc.product_id=${products.id} and strpos(upper(pc.code),${term})>0))`)).orderBy(products.name,products.id).limit(20);
  const available = await tx.select({productId:units.productId,unitId:units.id,number:serials.serialNumber,status:units.status})
    .from(units).innerJoin(serials,and(eq(serials.unitId,units.id),eq(serials.isCurrent,true)))
    .where(and(inArray(units.productId,rows.filter(r=>r.serialized).map(r=>r.productId)),
      includeWithdrawn ? or(eq(units.status,"OUT_OF_STOCK"),eq(units.locationId,command.locationId)) : eq(units.locationId,command.locationId)))
    .orderBy(serials.serialNumber,units.id);
  return rows.map(row=>({...row,available:available.filter(u=>u.productId===row.productId)}));
}
