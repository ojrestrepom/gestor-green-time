import "server-only";
import { and, eq } from "drizzle-orm";
import { inventoryAccess } from "@/constants/permissions";
import { authorization } from "../auth/request-authorization";
import type { SessionDb } from "../auth/session";
import { inventoryValuations as values, inventoryUnits as units, inventorySerialNumbers as serials,
  inventoryEntryCosts as costs, inventoryDocuments as docs, inventoryLines as lines,
  products, unitsOfMeasure as measures, currencies, warehouses, warehouseLocations as locations } from "../db/schema";
import { AppError } from "../errors/app-error";
import { inventoryTransaction, manageInventoryCosts } from "./inventory.service";
import { reviewValue, valuationOptions } from "./inventory-cost.service";
import type { EconomicCommand } from "@/validators/inventory.validation";

type Command = Extract<EconomicCommand,{action:"value"}>;

export function valuationManagement(db:SessionDb,headers:Headers,id:string) {
  return inventoryTransaction(db,headers,async tx=>{
    await authorization(tx,headers).requireAllPermissions(inventoryAccess.manageCosts);
    const [record] = await tx.select({value:values,code:products.currentCode,name:products.name,
      unit:measures.symbol,number:serials.serialNumber,place:locations.name,warehouse:warehouses.name,
      currency:currencies.code,decimals:currencies.decimalPlaces})
      .from(values).innerJoin(products,eq(products.id,values.productId))
      .innerJoin(measures,eq(measures.id,products.baseUnitId)).innerJoin(currencies,eq(currencies.id,values.currencyId))
      .leftJoin(units,eq(units.id,values.unitId)).leftJoin(serials,and(eq(serials.unitId,units.id),eq(serials.isCurrent,true)))
      .leftJoin(locations,eq(locations.id,units.locationId)).leftJoin(warehouses,eq(warehouses.id,locations.warehouseId))
      .where(eq(values.id,id)).for("share",{of:values});
    if (!record) throw new AppError("Valoración no disponible.",404,"NOT_FOUND");
    const options = await valuationOptions(tx,record.value);
    const entries = await Promise.all(options.entries.map(async entry=>{
      const [document] = await tx.select({code:docs.code}).from(costs)
        .innerJoin(lines,eq(lines.id,costs.lineId)).innerJoin(docs,eq(docs.id,lines.documentId)).where(eq(costs.id,entry.id));
      return {...entry,code:document.code};
    }));
    return {...record,options:{...options,entries}};
  });
}

export function previewValuation(db:SessionDb,headers:Headers,command:Command) {
  return inventoryTransaction(db,headers,async tx=>{
    await authorization(tx,headers).requireAllPermissions(inventoryAccess.manageCosts);
    const review = await reviewValue(tx,command);
    return {quantity:review.quantity, amount:review.amount, previous:review.old.knownAmount,
      known:review.knownAmount,pending:review.pendingQuantity,quality:review.quality};
  });
}

export function confirmValuation(db:SessionDb,headers:Headers,command:Command) {
  return manageInventoryCosts(db,headers,command);
}

export type ValuationManagement = Awaited<ReturnType<typeof valuationManagement>>;
export type ValuationPreview = Awaited<ReturnType<typeof previewValuation>>;
