import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { inventoryAccess } from "@/constants/permissions";
import type { TransferCommand, TransferFilters } from "@/validators/transfer.validation";
import { authorization } from "../auth/request-authorization";
import type { SessionDb } from "../auth/session";
import { readLines } from "../db/inventory.repository";
import { inventoryDocuments as docs, inventoryLineUnits as selections, inventorySerialNumbers as serials,
  products, warehouseLocations as locations, warehouses, users } from "../db/schema";
import { AppError } from "../errors/app-error";
import { inventoryLocations } from "./initial-inventory.service";
import { captureProducts, references } from "./inventory-capture-query";
import { inventoryTransaction, manageInventory } from "./inventory.service";

const transfers = eq(docs.type,"TRANSFER");

export function listTransfers(db:SessionDb,headers:Headers,filters:TransferFilters) {
  return inventoryTransaction(db,headers,async tx=>{
    const actor = await authorization(tx,headers).requireAllPermissions(inventoryAccess.read);
    const destination = alias(locations,"transfer_destination");
    const targetWarehouse = alias(warehouses,"transfer_target_warehouse");
    const rows = await tx.select({
      id:docs.id,code:docs.code,status:docs.status,
      date:sql<string>`coalesce(${docs.confirmedAt},${docs.createdAt})::text`,
      warehouse:warehouses.name,location:locations.name,
      targetWarehouse:targetWarehouse.name,destination:destination.name,
      responsible:users.name,total:sql<number>`count(*) over()::int`,
    }).from(docs).innerJoin(locations,eq(locations.id,docs.locationId))
      .innerJoin(warehouses,eq(warehouses.id,locations.warehouseId))
      .innerJoin(destination,eq(destination.id,docs.destinationId))
      .innerJoin(targetWarehouse,eq(targetWarehouse.id,destination.warehouseId))
      .innerJoin(users,eq(users.id,docs.createdBy))
      .where(and(transfers,filters.status?eq(docs.status,filters.status):undefined,
        filters.origin?eq(docs.locationId,filters.origin):undefined,
        filters.destination?eq(docs.destinationId,filters.destination):undefined,
        sql`strpos(upper(${docs.code}),upper(${filters.search}))>0`))
      .orderBy(desc(docs.createdAt),desc(docs.id)).limit(21).offset((filters.page-1)*20);
    return {rows:rows.slice(0,20),more:rows.length>20,places:await inventoryLocations(tx,false),
      create:inventoryAccess.manageTransfers.every(p=>actor.permissions.includes(p))};
  });
}

export function newTransfer(db:SessionDb,headers:Headers) {
  return inventoryTransaction(db,headers,async tx=>{
    await authorization(tx,headers).requireAllPermissions(inventoryAccess.manageTransfers);
    return inventoryLocations(tx,true);
  });
}

export function transferInventory(db:SessionDb,headers:Headers,command:TransferCommand) {
  return inventoryTransaction(db,headers,async tx=>{
    const auth = authorization(tx,headers);
    const actor = await auth.requireAllPermissions(inventoryAccess.read);
    if (command.action==="products") {
      await auth.requireAllPermissions(inventoryAccess.manageTransfers);
      return {action:command.action,items:await captureProducts(tx,command,false)};
    }
    const id = command.action==="save"?command.previous?.id:command.id;
    const [doc] = id ? await tx.select().from(docs).where(and(eq(docs.id,id),transfers))
      .for(command.action==="detail"?"share":"update"):[];
    if (id && !doc) throw new AppError("Transferencia no encontrada.",404,"NOT_FOUND");
    if (command.action==="detail") {
      const rows = await readLines(tx,doc.id);
      const productsFound = await references(tx,doc.locationId).where(inArray(products.id,rows.map(row=>row.productId)));
      const selected = await tx.select({lineId:selections.lineId,unitId:serials.unitId,number:serials.serialNumber})
        .from(selections).innerJoin(serials,and(eq(serials.unitId,selections.unitId),eq(serials.isCurrent,true)))
        .where(inArray(selections.lineId,rows.map(r=>r.id))).orderBy(serials.serialNumber);
      const places = await inventoryLocations(tx,false);
      const [responsible] = await tx.select({name:users.name}).from(users).where(eq(users.id,doc.createdBy));
      return {action:command.action,doc,responsible:responsible.name,
        origin:places.find(place=>place.id===doc.locationId)!,destination:places.find(place=>place.id===doc.destinationId)!,
        rows:rows.map(row=>({quantity:row.quantity,reference:productsFound.find(product=>product.productId===row.productId)!,
          selected:selected.filter(s=>s.lineId===row.id)})),
        edit:doc.status==="DRAFT"&&inventoryAccess.manageTransfers.every(p=>actor.permissions.includes(p)),
        confirm:doc.status==="DRAFT"&&inventoryAccess.confirmTransfers.every(p=>actor.permissions.includes(p))};
    }
    if (command.action!=="save") {
      await manageInventory(tx,headers,command);
      return {action:command.action,id:command.id};
    }
    const draft = {...command.draft,type:"TRANSFER",notes:command.draft.notes||null};
    const saved = await manageInventory(tx,headers,command.previous?
      {action:"update",...command.previous,draft}:{action:"create",draft});
    if (!("code" in saved)) throw new Error("Resultado de transferencia inesperado.");
    return {action:command.action,id:saved.id};
  });
}

export type TransferResponse = Awaited<ReturnType<typeof transferInventory>>;
export type TransferDetail = Extract<TransferResponse,{action:"detail"}>;
export type TransferProduct = Extract<TransferResponse,{action:"products"}>["items"][number];
