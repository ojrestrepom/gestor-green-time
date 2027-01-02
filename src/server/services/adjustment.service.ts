import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { inventoryAccess, type PermissionCode } from "@/constants/permissions";
import { economicCommand } from "@/validators/inventory.validation";
import type { AdjustmentCommand, AdjustmentFilters } from "@/validators/adjustment.validation";
import { authorization } from "../auth/request-authorization";
import type { SessionDb } from "../auth/session";
import type { AdministrationTransaction as Tx } from "../db/administration-lock";
import { conflict, readBalance, readLines } from "../db/inventory.repository";
import { inventoryDocuments as docs, inventoryEntryCosts as costs, inventoryLineUnits as selections,
  products as schemaProducts, inventorySerialNumbers as serials, warehouseLocations as locations, warehouses, users, currencies } from "../db/schema";
import { AppError } from "../errors/app-error";
import { captureProducts, references } from "./inventory-capture-query";
import { inventoryLocations } from "./initial-inventory.service";
import { inventoryTransaction, manageInventory } from "./inventory.service";
import { economicOperation } from "./inventory-cost.service";

const adjustments = inArray(docs.type,["ADJUSTMENT_IN","ADJUSTMENT_OUT"]);
export function listAdjustments(db:SessionDb,headers:Headers,filters:AdjustmentFilters) {
  return inventoryTransaction(db,headers,async tx=>{
    const actor = await authorization(tx,headers).requireAllPermissions(inventoryAccess.read);
    const rows = await tx.select({
      id:docs.id,code:docs.code,type:docs.type,status:docs.status,
      date:sql<string>`coalesce(${docs.confirmedAt},${docs.createdAt})::text`,
      warehouse:warehouses.name, location:locations.name, responsible:users.name,
      count:sql<boolean>`exists(select from inventory_lines l where l.document_id=${docs.id} and l.counted is not null)`,
      total:sql<number>`count(*) over()::int`,
    }).from(docs).innerJoin(locations,eq(locations.id,docs.locationId))
      .innerJoin(warehouses,eq(warehouses.id,locations.warehouseId)).innerJoin(users,eq(users.id,docs.createdBy))
      .where(and(adjustments,filters.status ? eq(docs.status,filters.status):undefined,
        filters.type ? eq(docs.type,filters.type):undefined,
        filters.locationId ? eq(docs.locationId,filters.locationId):undefined,
        sql`strpos(upper(${docs.code}),upper(${filters.search}))>0`))
      .orderBy(desc(docs.createdAt),desc(docs.id)).limit(21).offset((filters.page-1)*20);
    return {rows:rows.slice(0,20),more:rows.length>20,places:await inventoryLocations(tx,false),
      create:inventoryAccess.manageAdjustments.every(p=>actor.permissions.includes(p))};
  });
}

export function newAdjustment(db:SessionDb,headers:Headers) {
  return inventoryTransaction(db,headers,async tx=>{
    const actor = await authorization(tx,headers).requireAllPermissions(inventoryAccess.manageAdjustments);
    const economic = inventoryAccess.manageCosts.every(p=>actor.permissions.includes(p));
    return {places:await inventoryLocations(tx,true), economic};
  });
}

async function captureCosts(tx:Tx,id:string,version:number,actorId:string,input:Extract<AdjustmentCommand,{action:"save"}>) {
  const rows = await readLines(tx,id);
  for (const price of input.costs ?? []) {
    const line = rows.find(row=>row.productId===price.productId);
    const source = input.draft.lines.find(row=>row.productId===price.productId);
    if (!line || !source) conflict("Selecciona una línea de entrada para el costo.");
    const selected = await tx.select().from(selections).where(eq(selections.lineId,line.id));
    const exceptions = (price.units??[]).map(item=>{
      const unit = source.units[item.position];
      const record = unit && selected.find(row=>"unitId" in unit ? row.unitId===unit.unitId : row.serialNumber===unit.serialNumber);
      if (!record) conflict("Selecciona una unidad de la línea para el costo.");
      return {lineUnitId:record.id,cost:item.cost};
    });
    const result = await economicOperation(tx,economicCommand.parse({action:"capture",id,version,lineId:line.id,common:price.common,exceptions}),actorId);
    if (result.action!=="capture") throw new Error("Resultado de captura inesperado.");
    version=result.document.version;
  }
}

export function adjustmentInventory(db:SessionDb,headers:Headers,command:AdjustmentCommand) {
  return inventoryTransaction(db,headers,async(tx,actorId)=>{
    const auth = authorization(tx,headers);
    const actor = await auth.requireAllPermissions(inventoryAccess.read);
    const has = (permissions:readonly PermissionCode[])=>permissions.every(p=>actor.permissions.includes(p));
    if (command.action==="products") {
      await auth.requireAllPermissions(inventoryAccess.manageAdjustments);
      return {action:command.action,items:await captureProducts(tx,command,true)};
    }
    const id = command.action==="save" ? command.previous?.id : command.id;
    const [doc] = id ? await tx.select().from(docs).where(and(eq(docs.id,id),adjustments))
      .for(command.action==="detail"?"share":"update") : [];
    if (id && !doc) throw new AppError("Ajuste no encontrado.",404,"NOT_FOUND");
    if (command.action==="detail") {
      const rows = await readLines(tx,doc.id);
      const products = await references(tx,doc.locationId).where(inArray(schemaProducts.id,rows.map(row=>row.productId)));
      const selected = await tx.select({id:selections.id,lineId:selections.lineId,unitId:selections.unitId,
        serialNumber:sql<string>`coalesce(${selections.serialNumber},${serials.serialNumber})`})
        .from(selections).leftJoin(serials,and(eq(serials.unitId,selections.unitId),eq(serials.isCurrent,true)))
        .where(inArray(selections.lineId,rows.map(r=>r.id)));
      const prices = has(inventoryAccess.readCosts) && doc.type==="ADJUSTMENT_IN"
        ? await tx.select({lineId:costs.lineId,lineUnitId:costs.lineUnitId,unitCost:costs.unitCost,quality:costs.quality,
          reason:costs.reason,source:costs.source}).from(costs).where(inArray(costs.lineId,rows.map(r=>r.id))) : undefined;
      const [place] = (await inventoryLocations(tx,false)).filter(location=>location.id===doc.locationId);
      const [responsible] = await tx.select({name:users.name}).from(users).where(eq(users.id,doc.createdBy));
      const [original] = doc.correctsId ? await tx.select({code:docs.code}).from(docs).where(eq(docs.id,doc.correctsId)) : [];
      return {action:command.action,doc,place,correctsCode:original?.code,responsible:responsible.name,
        rows:rows.map(row=>({...row,reference:products.find(product=>product.productId===row.productId)!,
          selected:selected.filter(s=>s.lineId===row.id)})),
        ...(prices ? {prices,currency:(await tx.select({code:currencies.code}).from(currencies).where(eq(currencies.isBase,true)))[0]?.code}:{}),
        edit:doc.status==="DRAFT"&&has(inventoryAccess.manageAdjustments),
        confirm:doc.status==="DRAFT"&&has(inventoryAccess.confirmAdjustments)};
    }
    if (command.action!=="save") {
      await manageInventory(tx,headers,command);
      return {action:command.action,id:command.id};
    }
    await auth.requireAllPermissions(inventoryAccess.manageAdjustments);
    if (command.costs?.length) {
      await auth.requireAllPermissions(inventoryAccess.manageCosts);
      if (command.draft.type!=="ADJUSTMENT_IN") conflict("Solo las entradas admiten captura de costos.");
    }
    const draft = {...command.draft,lines:[...command.draft.lines]};
    if (command.correctsCode) {
      const [original] = await tx.select({id:docs.id}).from(docs)
        .where(and(eq(docs.code,command.correctsCode.toUpperCase()),eq(docs.status,"CONFIRMED")));
      if (!original) conflict("Selecciona un consecutivo confirmado para compensar.");
      draft.correctsId=original.id;
    }
    if (draft.correctsId && draft.correctsId===id) conflict("Elige un documento de origen distinto.");
    for (const line of command.draft.lines) {
      if (!line.count) continue;
      const {counted,reviewedBalance,reviewedVersion} = line.count;
      const exact = (n:string)=>n.replace(/^(0+)(?=\d)/,"").replace(/(\.\d*?)0+$/,"$1").replace(/\.$/,"");
      if (exact(counted)!==exact(reviewedBalance)) continue;
      const current = await readBalance(tx,line.productId,draft.locationId);
      if (current.version!==reviewedVersion || exact(current.quantity)!==exact(reviewedBalance)) {
        conflict("El saldo cambió. Revisa el conteo nuevamente.");
      }
      if (line.units.length) conflict("Un conteo sin diferencia no admite movimientos de series.");
      draft.lines=draft.lines.filter(candidate=>candidate.productId!==line.productId);
    }
    if (!draft.lines.length) conflict("El conteo no tiene diferencias que registrar.");
    const saved = await manageInventory(tx,headers,command.previous ?
      {action:"update",...command.previous,draft}:{action:"create",draft});
    if (!("code" in saved)) throw new Error("Resultado de ajuste inesperado.");
    await captureCosts(tx,saved.id,saved.version,actorId,command);
    return {action:command.action,id:saved.id};
  });
}

export type AdjustmentResponse = Awaited<ReturnType<typeof adjustmentInventory>>;
export type AdjustmentDetail = Extract<AdjustmentResponse,{action:"detail"}>;
export type AdjustmentProduct = Extract<AdjustmentResponse,{action:"products"}>["items"][number];
