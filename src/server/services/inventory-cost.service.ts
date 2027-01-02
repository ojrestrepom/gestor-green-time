import "server-only";
import { and, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import { AUDIT_ACTIONS as A } from "../../constants/audit.constants";
import type { EconomicCommand } from "../../validators/inventory.validation";
import type { AdministrationTransaction as Tx } from "../db/administration-lock";
import { conflict, type Document } from "../db/inventory.repository";
import { currencies, inventoryDocuments as docs, inventoryLines as lines, inventoryLineUnits as selections,
  inventoryEntryCosts as entries, inventoryMovements as moves, inventoryMovementCosts as snapshots,
  inventoryValuations as values, inventoryValuationEvents as events, products } from "../db/schema";
import { recordAudit } from "./audit.service";

type Value = typeof values.$inferSelect;
type Line = typeof lines.$inferSelect;
type Quality = Value["quality"];
type Cost = { amount:string | null; quality:Quality };
const zero = (n:string) => /^0+(\.0+)?$/.test(n);
const unavailable = "No se pudo validar la operación. Revisa el documento.";

// Para magnitudes no negativas, div evita el doble redondeo de la división numeric.
export function proportion(total: SQL, part: SQL, quantity: SQL) {
  return sql`trim_scale(div(2 * ${total} * ${part} * 1000000000000 + ${quantity},
    2 * nullif(${quantity},0)) * 0.000000000001)`;
}
const num = (value:string) => sql`${value}::numeric`;
async function decimal(tx:Tx, expression:SQL) {
  const [r] = (await tx.execute<{ result:string }>(sql`select trim_scale(${expression})::text as result`)).rows;
  if (!r.result || !/^\d{1,48}(\.\d{1,12})?$/.test(r.result)) conflict(unavailable);
  return r.result;
}

async function baseCurrency(tx:Tx) {
  const [base] = await tx.select().from(currencies).where(eq(currencies.isBase,true));
  if (!base) conflict(unavailable);
  return base;
}

async function lockProduct(tx:Tx, id:string) {
  const [product] = await tx.select({ id:products.id }).from(products).where(eq(products.id,id)).for("update");
  if (!product) conflict("Producto no disponible.");
}

async function capture(tx:Tx, c:Extract<EconomicCommand,{action:"capture"}>, actorId:string) {
  const [doc] = await tx.select().from(docs).where(eq(docs.id,c.id)).for("update");
  if (doc.status !== "DRAFT" || doc.version !== c.version || !["INITIAL","ADJUSTMENT_IN"].includes(doc.type)) {
    conflict("Revisa la versión y el estado del ingreso.");
  }
  const [line] = await tx.select().from(lines).where(and(eq(lines.id,c.lineId),eq(lines.documentId,c.id)));
  if (!line || zero(line.quantity)) conflict("Selecciona una línea de entrada positiva.");
  await lockProduct(tx,line.productId);
  const currencyId = (await baseCurrency(tx)).id;
  const selected = await tx.select().from(selections).where(eq(selections.lineId,line.id));
  const overrides = new Map(c.exceptions.map(x=>[x.lineUnitId,x.cost]));
  if (c.exceptions.some(x=>!selected.some(u=>u.id===x.lineUnitId))) conflict("Revisa las unidades seleccionadas.");
  for (const unit of selected.length ? selected : [null]) {
    const input = (unit && overrides.get(unit.id)) ?? c.common;
    if (!input) continue;
    let quality:Quality, unitCost:string|null;
    if ("reuse" in input) {
      if (!unit?.unitId) conflict("Selecciona una unidad retirada.");
      const [last] = (await tx.execute<{amount:string|null; quality:Quality}>(sql`
        select c.amount::text, c.quality from inventory_movement_costs c
        join inventory_movements m on m.id=c.movement_id join inventory_lines l on l.id=m.line_id
        join inventory_documents d on d.id=l.document_id
        where c.unit_id=${unit.unitId} and d.type='ADJUSTMENT_OUT' and d.status='CONFIRMED'
        order by d.confirmed_at desc limit 1`)).rows;
      if (!last?.amount || last.quality==="PENDING") conflict("La última salida no tiene costo determinado.");
      unitCost=last.amount;
      quality=last.quality;
    } else {
      quality=input.quality;
      unitCost=input.quality==="PENDING" ? null : input.unitCost;
      if (unitCost !== null && unit?.unitId && !("reason" in input && input.reason)) conflict("Justifica el costo de reincorporación.");
      if (unitCost !== null && !unit && doc.type==="ADJUSTMENT_IN" && !("reason" in input && input.reason)) {
        const different = await tx.$count(values,and(eq(values.productId,line.productId),isNull(values.unitId),
          sql`quality <> 'PENDING' and known_amount <> quantity * ${num(unitCost)}`));
        if (different) conflict("Justifica el costo distinto del promedio.");
      }
    }
    const fields = { currencyId, unitCost, quality, reason:"reason" in input ? input.reason ?? null : null,
      source:"source" in input ? input.source ?? null : null };
    await tx.insert(entries).values({ lineId:line.id,lineUnitId:unit?.id ?? null,...fields })
      .onConflictDoUpdate({ target:[entries.lineId,entries.lineUnitId], set:fields });
  }
  const [updated] = await tx.update(docs).set({ version:doc.version+1 }).where(eq(docs.id,doc.id)).returning();
  await recordAudit(tx,{ actorId,entityId:doc.id,entityType:"inventory_document",action:A.INVENTORY_UPDATED,
    previousValues:null,newValues:{code:doc.code,version:updated.version} });
  return updated;
}

async function verifyTotals(tx:Tx, productId:string, currencyId:string) {
  const [r] = (await tx.execute(sql`
    select coalesce((select sum(quantity) from inventory_balances where product_id=${productId}),0)
      = coalesce(sum(v.quantity),0) and not exists (
        select from inventory_valuations x left join inventory_units u on u.id=x.unit_id
        where x.product_id=${productId} and (x.currency_id<>${currencyId}
          or (x.unit_id is not null and (x.quantity=1)<>(u.status='IN_STOCK'))))
      as ok from inventory_valuations v where v.product_id=${productId}`)).rows;
  if (!r.ok) conflict(unavailable);
}

export async function prepareValuation(tx:Tx, rows:Line[]) {
  const base = await baseCurrency(tx);
  // Productos ya bloqueados por el núcleo físico, incluso si aún no hay valoración.
  for (const line of rows) {
    await verifyTotals(tx,line.productId,base.id);
    if (await tx.$count(entries,and(eq(entries.lineId,line.id),sql`currency_id <> ${base.id}`))) conflict(unavailable);
  }
  return base.id;
}

async function movementCost(tx:Tx, doc:Document, line:Line, unitId:string|null, old:Value|undefined,
  currencyId:string, quantity:string):Promise<Cost> {
  const incoming = doc.type==="INITIAL" || doc.type==="ADJUSTMENT_IN";
  const determined = old && old.quality!=="PENDING";
  if (incoming) {
    const [selected] = unitId ? (await tx.execute<{id:string}>(sql`
      select l.id from inventory_line_units l left join inventory_serial_numbers s
        on s.unit_id=${unitId} and s.is_current
      where l.line_id=${line.id} and (l.unit_id=${unitId} or l.serial_number=s.serial_number)`)).rows : [];
    if (unitId && !selected) conflict(unavailable);
    const [entry] = await tx.select().from(entries).where(and(eq(entries.lineId,line.id),
      selected ? eq(entries.lineUnitId,selected.id) : isNull(entries.lineUnitId)));
    if (entry && determined && !unitId && doc.type==="ADJUSTMENT_IN" && entry.unitCost!==null && !entry.reason) {
      const same = await tx.execute(sql`select ${num(old.knownAmount)}=${num(old.quantity)}*${num(entry.unitCost)} as ok`);
      if (!same.rows[0].ok) conflict(unavailable);
    }
    if (entry) return { quality:entry.quality, amount:entry.unitCost===null ? null :
      await decimal(tx,sql`${num(quantity)} * ${num(entry.unitCost)}`) };
    if (!determined || unitId || doc.type==="INITIAL") {
      await tx.insert(entries).values({lineId:line.id,lineUnitId:selected?.id ?? null,currencyId,quality:"PENDING"});
      return {quality:"PENDING",amount:null};
    }
  }
  if (!determined) return {quality:"PENDING",amount:null};
  return { quality:old.quality, amount:await decimal(tx,proportion(num(old.knownAmount),num(quantity),num(old.quantity))) };
}

async function updateValue(tx:Tx, productId:string, unitId:string|null, currencyId:string,
  old:Value|undefined, qty:string, cost:Cost, outgoing:boolean) {
  const sign = outgoing ? sql`-` : sql`+`;
  const quantity = await decimal(tx,sql`${num(old?.quantity ?? "0")} ${sign} ${num(qty)}`);
  const empty = zero(quantity);
  const reconcile = !empty && !unitId && (!!old?.needsReconciliation || (outgoing && cost.amount===null));
  const pendingQuantity = empty ? "0" : reconcile ? quantity :
    await decimal(tx,sql`${num(old?.pendingQuantity ?? "0")} + ${num(cost.amount===null ? qty : "0")}`);
  const knownAmount = empty || reconcile ? "0" : await decimal(tx,
    sql`${num(old?.knownAmount ?? "0")} ${sign} ${num(cost.amount ?? "0")}`);
  const quality:Quality = empty || !zero(pendingQuantity) ? "PENDING" :
    old?.quality==="ESTIMATED" || cost.quality==="ESTIMATED" ? "ESTIMATED" : "DOCUMENTED";
  const fields = { quantity,knownAmount,pendingQuantity,quality,needsReconciliation:reconcile };
  if (old) await tx.update(values).set({...fields,version:old.version+1}).where(eq(values.id,old.id));
  else await tx.insert(values).values({productId,unitId,currencyId,...fields});
}

export async function applyValuation(tx:Tx, doc:Document, rows:Line[], currencyId:string) {
  for (const line of rows) {
    if (zero(line.quantity)) continue;
    const legs = await tx.select().from(moves).where(eq(moves.lineId,line.id));
    if (legs.length !== (doc.type==="TRANSFER" ? 2 : 1)) conflict(unavailable);
    const linked = (await tx.execute<{id:string}>(sql`select unit_id as id from inventory_movement_units
      where movement_id=${legs[0].id} order by unit_id`)).rows;
    for (const unitId of linked.length ? linked.map(u=>u.id) : [null]) {
      const [old] = await tx.select().from(values).where(and(eq(values.productId,line.productId),
        unitId ? eq(values.unitId,unitId) : isNull(values.unitId))).for("update");
      const qty = unitId ? "1" : line.quantity;
      const cost = await movementCost(tx,doc,line,unitId,old,currencyId,qty);
      await tx.insert(snapshots).values(legs.map(m=>({movementId:m.id,unitId,currencyId,...cost})));
      if (doc.type!=="TRANSFER") await updateValue(tx,line.productId,unitId,currencyId,old,qty,cost,doc.type==="ADJUSTMENT_OUT");
    }
    await verifyTotals(tx,line.productId,currencyId);
  }
}

// Solo al completar: recuperar la calidad conocida que el estado PENDING oculta.
// Los traslados no abren ni cierran ciclos de valoración.
async function currentEntries(tx:Tx, value:Value) {
  return (await tx.execute<{id:string|null; quantity:string; estimated:boolean}>(sql`
    with ledger as (
      select m.line_id, d.confirmed_at, m.quantity, mc.quality,
        sum(case when mc.unit_id is null then m.quantity else sign(m.quantity) end) over (order by d.confirmed_at, m.id) as running
      from inventory_movements m join inventory_lines l on l.id=m.line_id
      join inventory_documents d on d.id=l.document_id
      join inventory_movement_costs mc on mc.movement_id=m.id
      where m.product_id=${value.productId} and d.type<>'TRANSFER' and d.status='CONFIRMED'
        and mc.unit_id is not distinct from ${value.unitId}::uuid
    ), boundary as (
      select greatest(coalesce((select max(confirmed_at) from ledger where running=0),'-infinity'),
        coalesce((select max(created_at) from inventory_valuation_events where valuation_id=${value.id}
          and type in ('RECONCILE','CORRECT')),'-infinity')) as start
    )
    select e.id, l.quantity::text, l.quality='ESTIMATED' as estimated
    from ledger l cross join boundary b
    left join inventory_entry_costs e on e.line_id=l.line_id and e.quality='PENDING'
      and (e.line_unit_id is null or exists (
        select from inventory_line_units u left join inventory_serial_numbers s
          on s.unit_id=${value.unitId} and s.serial_number=u.serial_number
        where u.id=e.line_unit_id and (u.unit_id=${value.unitId} or s.id is not null)))
      and not exists(select from inventory_valuation_events ev where ev.entry_cost_id=e.id)
    where l.confirmed_at>b.start and l.quantity>0
    union all select null, '0', quality='ESTIMATED' from inventory_valuation_events, boundary
      where valuation_id=${value.id} and created_at>=boundary.start`)).rows;
}

type ValueCommand = Extract<EconomicCommand,{action:"value"}>;
function acceptsOperation(old:Value,type:ValueCommand["type"]) {
  if (zero(old.quantity)) return false;
  if (type==="COMPLETE") return old.quality==="PENDING" && !old.needsReconciliation;
  if (type==="CORRECT") return old.quality!=="PENDING";
  return !old.unitId && (old.needsReconciliation || old.quality==="ESTIMATED");
}

export async function valuationOptions(tx:Tx,value:Value) {
  const entries = acceptsOperation(value,"COMPLETE") ? (await currentEntries(tx,value)).filter(row=>row.id)
    .map(row=>({id:row.id!,quantity:value.unitId?"1":row.quantity})) : [];
  return {entries,correct:acceptsOperation(value,"CORRECT"),reconcile:acceptsOperation(value,"RECONCILE")};
}

export async function reviewValue(tx:Tx, c:ValueCommand) {
  const [target] = await tx.select({productId:values.productId}).from(values).where(eq(values.id,c.id));
  if (!target) conflict("Valoración no disponible.");
  await lockProduct(tx,target.productId);
  const [old] = await tx.select().from(values).where(and(eq(values.id,c.id),eq(values.version,c.version),
    eq(values.quantity,c.quantity))).for("update");
  if (!old || zero(old.quantity)) conflict("Revisa la cantidad y versión vigentes.");
  await verifyTotals(tx,old.productId,(await baseCurrency(tx)).id);
  const complete = c.type==="COMPLETE";
  const correct = c.type==="CORRECT";
  if (!acceptsOperation(old,c.type)) {
    conflict("La operación no corresponde al estado de valoración.");
  }
  const components = complete ? await currentEntries(tx,old) : [];
  const pending = components.filter(r=>r.id);
  const entry = c.entryCostId ? pending.find(r=>r.id===c.entryCostId) : pending.length===1 ? pending[0] : undefined;
  if (complete && !entry) conflict("Selecciona una entrada pendiente vigente.");
  const quantity = entry ? (old.unitId ? "1" : entry.quantity) : old.quantity;
  const amount = c.amount ?? await decimal(tx,sql`${num(quantity)} * ${num(c.unitCost!)}`);
  if (old.unitId && !/^\d{1,18}(\.\d{1,6})?$/.test(amount)) conflict("Revisa la precisión del costo individual.");
  const knownAmount = complete ? await decimal(tx,sql`${num(old.knownAmount)} + ${num(amount)}`) : amount;
  const pendingQuantity = complete ? await decimal(tx,sql`${num(old.pendingQuantity)} - ${num(quantity)}`) : "0";
  const quality:Quality = !zero(pendingQuantity) ? "PENDING" :
    (correct && !old.unitId && old.quality==="ESTIMATED") || components.some(r=>r.estimated) ? "ESTIMATED" : c.quality;
  return {old,entry,quantity,amount,knownAmount,pendingQuantity,quality};
}

async function changeValue(tx:Tx,c:ValueCommand,actorId:string) {
  const {old,entry,quantity,amount,knownAmount,pendingQuantity,quality} = await reviewValue(tx,c);
  const complete = c.type==="COMPLETE";
  const version = old.version+1;
  const [updated] = await tx.update(values).set({quality,version,knownAmount,pendingQuantity,needsReconciliation:false})
    .where(eq(values.id,old.id)).returning();
  await tx.insert(events).values({ valuationId:old.id,version,entryCostId:entry?.id ?? null,
    createdAt:sql`clock_timestamp()`,createdBy:actorId,reason:c.reason,type:c.type,quantity,
    previousAmount:old.quality==="PENDING" ? null : old.knownAmount,previousQuality:old.quality,
    amount,quality:complete ? c.quality : quality });
  return updated;
}

async function valuation(tx:Tx, c:Extract<EconomicCommand,{action:"valuation"}>) {
  await lockProduct(tx,c.productId);
  const local = !!(c.locationId || c.warehouseId);
  const ratio = proportion(sql`v.known_amount`,sql`b.q`,sql`v.quantity`);
  const avg = proportion(sql`v.known_amount`,sql`1`,sql`v.quantity`);
  const scope = sql`(${c.locationId ?? null}::uuid is null or l.id=${c.locationId ?? null})
    and (${c.warehouseId ?? null}::uuid is null or l.warehouse_id=${c.warehouseId ?? null})`;
  const rows = (await tx.execute<{id:string; quality:Quality; unitId:string|null; version:number; quantity:string;
    amount:string|null; knownAmount:string|null; average:string|null; pendingQuantity:string|null;
    needsReconciliation:boolean; currencyId:string}>(sql`
    with balance as (select coalesce(sum(b.quantity),0) q from inventory_balances b
      join warehouse_locations l on l.id=b.location_id where b.product_id=${c.productId} and ${scope})
    select v.id, v.unit_id as "unitId", v.version, v.currency_id as "currencyId", v.quality,
      v.needs_reconciliation as "needsReconciliation",
      trim_scale(case when v.unit_id is null then b.q else v.quantity end)::text as quantity,
      case when v.quality<>'PENDING' and v.unit_id is null then ${avg}::text end as average,
      case when v.quality<>'PENDING' then
        (case when v.unit_id is null then ${ratio} else v.known_amount end)::text end as amount,
      case when not v.needs_reconciliation and (v.quantity=0 or v.pending_quantity<v.quantity) and not (${local} and v.quality='PENDING' and v.unit_id is null)
        then (case when v.unit_id is null and v.quality<>'PENDING' then ${ratio} else v.known_amount end)::text end as "knownAmount",
      case when not (${local} and v.unit_id is null and v.quality='PENDING') then v.pending_quantity::text
        when not v.needs_reconciliation and b.q=v.quantity then v.pending_quantity::text
        when not v.needs_reconciliation and v.pending_quantity=v.quantity then b.q::text end as "pendingQuantity"
    from inventory_valuations v cross join balance b left join inventory_units u on u.id=v.unit_id
    left join warehouse_locations l on l.id=u.location_id
    where v.product_id=${c.productId} and ((v.unit_id is null and (not ${local} or b.q>0))
      or (v.unit_id is not null and v.quantity=1 and ${scope})) order by v.unit_id`)).rows;
  const total = (await tx.execute<{quantity:string|null;amount:string|null;knownAmount:string|null;pendingQuantity:string|null}>(sql`
    select trim_scale(sum(quantity))::text as quantity,
      case when bool_and(amount is not null) then trim_scale(sum(amount))::text end as amount,
      trim_scale(sum("knownAmount"))::text as "knownAmount",
      case when bool_and("pendingQuantity" is not null) then trim_scale(sum("pendingQuantity"))::text end as "pendingQuantity"
    from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as r(quantity numeric,amount numeric,"knownAmount" numeric,"pendingQuantity" numeric)`)).rows[0];
  const pendingEntries = [];
  if (!local) {
    const incomplete = await tx.select().from(values).where(and(eq(values.productId,c.productId),
      eq(values.needsReconciliation,false),sql`${values.pendingQuantity}>0`));
    for (const item of incomplete) {
      for (const entry of await currentEntries(tx,item)) {
        if (entry.id) pendingEntries.push({ valuationId:item.id, entryCostId:entry.id,
          quantity:item.unitId ? "1" : entry.quantity });
      }
    }
  }
  return {action:c.action,rows,total,pendingEntries};
}

export async function economicOperation(tx:Tx, c:EconomicCommand, actorId:string) {
  switch (c.action) {
    case "capture": return {action:c.action, document:await capture(tx,c,actorId)};
    case "value": return {action:c.action, value:await changeValue(tx,c,actorId)};
    case "valuation": return valuation(tx,c);
    case "costs": {
      const [doc] = await tx.select().from(docs).where(eq(docs.id,c.id)).for("share");
      if (!doc) conflict("Documento no disponible.");
      const ids = (await tx.select({id:lines.id}).from(lines).where(eq(lines.documentId,c.id))).map(l=>l.id);
      return {action:c.action,doc, selections:await tx.select().from(selections).where(inArray(selections.lineId,ids)),
        entries:await tx.select().from(entries).where(inArray(entries.lineId,ids))};
    }
    case "history": {
      await lockProduct(tx,c.productId);
      const movements = (await tx.execute(sql`select m.id,m.line_id,m.location_id,m.quantity::text,d.code,d.confirmed_at,
        s.unit_id,s.amount::text,s.quality,s.currency_id from inventory_movements m
        join inventory_movement_costs s on s.movement_id=m.id join inventory_lines l on l.id=m.line_id
        join inventory_documents d on d.id=l.document_id where m.product_id=${c.productId}
        and (${c.unitId ?? null}::uuid is null or s.unit_id=${c.unitId ?? null}) order by d.confirmed_at,m.id`)).rows;
      const changes = (await tx.execute(sql`select e.*, v.unit_id, v.currency_id,
        e.previous_amount is null as "unknownBasis", trim_scale(e.amount-e.previous_amount)::text as impact
        from inventory_valuation_events e join inventory_valuations v on v.id=e.valuation_id
        where v.product_id=${c.productId} and (${c.unitId ?? null}::uuid is null or v.unit_id=${c.unitId ?? null})
        order by e.created_at,e.version`)).rows;
      return {action:c.action,movements,changes};
    }
  }
}
