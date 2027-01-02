import "server-only";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { inventoryAccess as access, type PermissionCode } from "../../constants/permissions";
import type { InitialCommand, InitialCost, InitialRow } from "../../validators/initial-inventory.validation";
import { authorization } from "../auth/request-authorization";
import type { SessionDb } from "../auth/session";
import type { AdministrationTransaction as Tx } from "../db/administration-lock";
import { readLines } from "../db/inventory.repository";
import { inventoryDocuments as docs, inventoryLineUnits as selections, inventoryEntryCosts as costs,
  users, warehouseLocations as places, warehouses, products, unitsOfMeasure as measures, currencies } from "../db/schema";
import { AppError } from "../errors/app-error";
import { inventoryTransaction, manageInventory } from "./inventory.service";
import { economicOperation } from "./inventory-cost.service";
import { initialPosition, serialNotes } from "../db/initial-notes";

export const inventoryProduct = { productId:products.id, name:products.name, code:products.currentCode,
  unitId:products.baseUnitId, symbol:measures.symbol, fractions:measures.allowsFractions,
  serialized:products.requiresSerialNumber };
const size = 20;
export async function inventoryLocations(tx:Tx, active:boolean) {
  return tx.select({ id:places.id,name:places.name,warehouseId:warehouses.id,warehouse:warehouses.name,
    kind:warehouses.kind,code:places.code,warehouseCode:warehouses.code })
    .from(places).innerJoin(warehouses,eq(places.warehouseId,warehouses.id))
    .where(active ? and(eq(places.isActive,true),eq(warehouses.isActive,true)) : undefined)
    .orderBy(warehouses.name,warehouses.id,places.name,places.id);
}

async function directory(tx:Tx,c:Extract<InitialCommand,{action:"list"}>,canCreate:boolean) {
  const where = and(eq(docs.type,"INITIAL"),c.status && eq(docs.status,c.status),
    c.warehouseId ? eq(places.warehouseId,c.warehouseId) : undefined,
    c.locationId ? eq(docs.locationId,c.locationId) : undefined,
    c.from ? gte(docs.countedOn,c.from) : undefined,c.to ? lte(docs.countedOn,c.to) : undefined,
    sql`strpos(upper(${docs.code}),upper(${c.search}))>0`);
  const [count] = await tx.select({n:sql<number>`count(*)::int`}).from(docs)
    .innerJoin(places,eq(docs.locationId,places.id)).where(where);
  const pages = Math.max(1,Math.ceil(count.n/size));
  const page = Math.min(pages,c.page);
  const items = await tx.select({id:docs.id,code:docs.code,status:docs.status,countedOn:docs.countedOn,
    confirmedAt:sql<string|null>`${docs.confirmedAt}::text`,responsible:users.name,
    location:places.name,warehouse:warehouses.name}).from(docs)
    .innerJoin(places,eq(docs.locationId,places.id)).innerJoin(warehouses,eq(places.warehouseId,warehouses.id))
    .innerJoin(users,eq(docs.createdBy,users.id)).where(where)
    .orderBy(desc(docs.createdAt),desc(docs.id)).limit(size).offset((page-1)*size);
  return {action:c.action,items,page,pages,total:count.n,canCreate,places:await inventoryLocations(tx,false)};
}

function toCost(row:typeof costs.$inferSelect):InitialCost {
  const source = row.source ?? undefined;
  return row.quality==="PENDING" ? {quality:"PENDING",source} :
    {quality:row.quality,unitCost:row.unitCost!,source,reason:row.reason ?? undefined};
}

async function detail(tx:Tx,id:string|undefined,userId:string,has:(p:readonly PermissionCode[])=>boolean) {
  const confirmer = alias(users,"confirmer");
  const [doc] = id ? await tx.select({id:docs.id,version:docs.version,code:docs.code,status:docs.status,
    locationId:docs.locationId,warehouseId:places.warehouseId,warehouse:warehouses.name,location:places.name,
    notes:docs.notes,countedOn:docs.countedOn,responsible:users.name,confirmedBy:confirmer.name,
    confirmedAt:sql<string|null>`${docs.confirmedAt}::text`}).from(docs)
    .innerJoin(places,eq(places.id,docs.locationId)).innerJoin(warehouses,eq(warehouses.id,places.warehouseId))
    .innerJoin(users,eq(users.id,docs.createdBy)).leftJoin(confirmer,eq(confirmer.id,docs.confirmedBy))
    .where(and(eq(docs.id,id),eq(docs.type,"INITIAL"))).for("share",{of:docs}) : [];
  if (id && !doc) throw new AppError("Inventario inicial no encontrado.",404,"NOT_FOUND");
  const open = !doc || doc.status==="DRAFT";
  const edit = open && has(access.manageInitial);
  const economic = has(access.readCosts);
  const rows = doc ? (await readLines(tx,doc.id)).sort((a,b)=>initialPosition(a.notes)-initialPosition(b.notes)) : [];
  const ids = rows.map(r=>r.id);
  const refs = await tx.select(inventoryProduct).from(products).innerJoin(measures,eq(products.baseUnitId,measures.id))
    .where(inArray(products.id,rows.map(r=>r.productId)));
  const selected = await tx.select().from(selections).where(inArray(selections.lineId,ids)).orderBy(selections.serialNumber);
  const prices = economic ? await tx.select().from(costs).where(inArray(costs.lineId,ids)) : [];
  const [base] = economic ? await tx.select({code:currencies.code,decimalPlaces:currencies.decimalPlaces}).from(currencies).where(eq(currencies.isBase,true)) : [];
  const [actor] = await tx.select({name:users.name}).from(users).where(eq(users.id,userId));
  const lines = rows.map(row=>{
    const ref = refs.find(p=>p.productId===row.productId)!;
    const notes = serialNotes(row.notes);
    const cost = prices.find(p=>p.lineId===row.id && !p.lineUnitId);
    const serials = selected.filter(u=>u.lineId===row.id).map(u=>{
      const price = prices.find(p=>p.lineUnitId===u.id);
      return {serialNumber:u.serialNumber!,notes:notes.get(u.serialNumber!) ?? "",...(price ? {cost:toCost(price)} : {})};
    });
    return {...ref,unitId:row.unitId,quantity:row.quantity,serials,...(cost ? {cost:toCost(cost)} : {})};
  });
  return {action:"detail" as const,doc:doc ?? null,lines,actor:actor.name,places:edit ? await inventoryLocations(tx,true) : [],
    edit,confirm:open && !!doc && has(access.confirmInitial),
    ...(economic ? {currency:base?.code,decimalPlaces:base?.decimalPlaces,editCosts:edit && has(access.manageCosts)} : {})};
}

async function saveCosts(tx:Tx,actorId:string,id:string,version:number,input:InitialRow[]) {
  const rows = await readLines(tx,id);
  for (const item of input) {
    const line = rows.find(l=>l.productId===item.productId)!;
    if (/^0+(\.0+)?$/.test(item.quantity)) {
      if (item.cost?.quality==="PENDING") {
        await tx.delete(costs).where(eq(costs.lineId,line.id));
      } else if (item.cost || await tx.$count(costs,eq(costs.lineId,line.id))) {
        throw new AppError("El cambio requiere revisión autorizada.",409,"CONFLICT");
      }
      continue;
    }
    if (!item.cost && !item.serials.some(s=>s.cost)) continue;
    const units = await tx.select().from(selections).where(eq(selections.lineId,line.id));
    const exceptions = item.serials.flatMap(s=>s.cost ? [{
      lineUnitId:units.find(u=>u.serialNumber===s.serialNumber)!.id,cost:s.cost,
    }] : []);
    const updated = await economicOperation(tx,{action:"capture",id,version,lineId:line.id,common:item.cost,exceptions},actorId);
    if (updated.action!=="capture") throw new Error();
    version=updated.document.version;
  }
}

export function initialInventory(db:SessionDb,headers:Headers,c:InitialCommand) {
  return inventoryTransaction(db,headers,async (tx,actorId)=>{
    const auth = authorization(tx,headers);
    const actor = await auth.requireAllPermissions(access.read);
    const has = (permissions:readonly PermissionCode[])=>permissions.every(p=>actor.permissions.includes(p));
    if (c.action==="list") return directory(tx,c,has(access.manageInitial));
    if (c.action==="products") {
      await auth.requireAllPermissions(access.manageInitial);
      const term = sql`upper(${c.search})`;
      const refs = await tx.select(inventoryProduct).from(products).innerJoin(measures,eq(products.baseUnitId,measures.id))
        .where(and(eq(products.isActive,true),eq(products.tracksInventory,true),
          sql`(strpos(upper(${products.name}),${term})>0 or exists
            (select from product_codes pc where pc.product_id=${products.id} and strpos(upper(pc.code),${term})>0))`))
        .orderBy(products.name,products.id).limit(size+1).offset((c.page-1)*size);
      return {action:c.action,items:refs.slice(0,size),more:refs.length>size};
    }
    if (c.action==="detail") {
      if (!c.id) await auth.requireAllPermissions(access.manageInitial);
      return detail(tx,c.id,actorId,has);
    }
    const id = c.action==="save" ? c.previous?.id : c.id;
    if (id && !await tx.$count(docs,and(eq(docs.id,id),eq(docs.type,"INITIAL")))) {
      throw new AppError("Inventario inicial no encontrado.",404,"NOT_FOUND");
    }
    if (c.action!=="save") {
      await manageInventory(tx,headers,c);
      return {action:c.action,id:c.id};
    }
    await auth.requireAllPermissions(access.manageInitial);
    const priced = c.lines.some(l=>l.cost || l.serials.some(s=>s.cost));
    if (priced) await auth.requireAllPermissions(access.manageCosts);
    const draft = {type:"INITIAL",locationId:c.locationId,countedOn:c.countedOn,notes:c.notes || null,
      lines:c.lines.map((l,position)=>{
        const notes = l.serials.filter(s=>s.notes).map(s=>[s.serialNumber,s.notes]);
        return {productId:l.productId,unitId:l.unitId,quantity:l.quantity,
          units:l.serials.map(({serialNumber})=>({serialNumber})),
          notes:JSON.stringify({serialNotes:notes,position})};
      })};
    const saved = await manageInventory(tx,headers,c.previous ? {action:"update",...c.previous,draft} : {action:"create",draft});
    if (!("code" in saved)) throw new Error();
    if (priced || c.previous) await saveCosts(tx,actorId,saved.id,saved.version,c.lines);
    return {action:c.action,id:saved.id};
  });
}

export type InitialResponse = Awaited<ReturnType<typeof initialInventory>>;
export type InitialDetail = Extract<InitialResponse,{action:"detail"}>;
export type InitialProduct = Extract<InitialResponse,{action:"products"}>["items"][number];
