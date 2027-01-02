import "server-only";
import { inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { inventoryAccess } from "@/constants/permissions";
import { authorization } from "../auth/request-authorization";
import type { SessionDb } from "../auth/session";
import { inventoryTransaction } from "./inventory.service";
import { inventoryValuations as values } from "../db/schema";
import { proportion, valuationOptions } from "./inventory-cost.service";

export const valuationQuery = z.object({
  search:z.string().trim().max(254).catch(""),
  product:z.uuid().optional().catch(undefined),
  category:z.uuid().optional().catch(undefined),
  warehouse:z.uuid().optional().catch(undefined),
  location:z.uuid().optional().catch(undefined),
  quality:z.enum(["DOCUMENTED","ESTIMATED","PENDING"]).optional().catch(undefined),
  page:z.coerce.number().int().min(1).max(1000000).catch(1),
});

type Query = z.infer<typeof valuationQuery>;
type Row = {
  id:string; valuationId:string; code:string; name:string; unit:string; serial:string|null;
  quality:string; quantity:string; known:string|null; pending:string|null; average:string|null;
  currency:string; decimals:number; totalKnown:string|null; pendingReferences:number; totalRows:number;
};

export function readValuation(db:SessionDb, headers:Headers, query:Query, exportAll=false, includeManagement=false) {
  return inventoryTransaction(db,headers,async tx=>{
    const actor = await authorization(tx,headers).requireAllPermissions(inventoryAccess.readCosts);
    const local = !!(query.warehouse || query.location);
    const location = sql`(${query.location ?? null}::uuid is null or l.id=${query.location ?? null}::uuid)
      and (${query.warehouse ?? null}::uuid is null or l.warehouse_id=${query.warehouse ?? null}::uuid)`;
    const {rows} = await tx.execute<Row>(sql`
      with balances as (
        select b.product_id,sum(b.quantity) q from inventory_balances b
        join warehouse_locations l on l.id=b.location_id where ${location} group by b.product_id
      ), scoped as (
        select p.id,v.id as "valuationId",p.current_code as code,p.name,m.symbol as unit,s.serial_number as serial,
          v.quality,c.code as currency,c.decimal_places as decimals,
          case when v.unit_id is null then coalesce(b.q,0) else v.quantity end as quantity,
          case when v.quality <> 'PENDING' then
            case when v.unit_id is null then ${proportion(sql`v.known_amount`,sql`b.q`,sql`v.quantity`)} else v.known_amount end
            when not v.needs_reconciliation and v.pending_quantity<v.quantity and not (${local} and v.unit_id is null)
              then v.known_amount end as known,
          case when not (${local} and v.unit_id is null and v.quality='PENDING') then v.pending_quantity
            when not v.needs_reconciliation and b.q=v.quantity then v.pending_quantity
            when not v.needs_reconciliation and v.pending_quantity=v.quantity then b.q end as pending,
          case when v.quality<>'PENDING' then
            case when v.unit_id is null then ${proportion(sql`v.known_amount`,sql`1`,sql`v.quantity`)} else v.known_amount end end as average
        from inventory_valuations v join products p on p.id=v.product_id
        join units_of_measure m on m.id=p.base_unit_id join currencies c on c.id=v.currency_id
        left join balances b on b.product_id=p.id
        left join inventory_units u on u.id=v.unit_id
        left join warehouse_locations l on l.id=u.location_id
        left join inventory_serial_numbers s on s.unit_id=u.id and s.is_current
        where ((v.unit_id is null and coalesce(b.q,0)>0) or (v.unit_id is not null and v.quantity=1 and ${location}))
          and (${query.category ?? null}::uuid is null or p.category_id=${query.category ?? null}::uuid)
          and (${query.product ?? null}::uuid is null or p.id=${query.product ?? null}::uuid)
          and (${query.quality ?? null}::text is null or v.quality=${query.quality ?? null})
          and (strpos(upper(p.name),upper(${query.search}))>0 or exists (
            select from product_codes pc where pc.product_id=p.id and strpos(upper(pc.code),upper(${query.search}))>0))
      ), totals as (
        select trim_scale(sum(known))::text as "totalKnown",
          count(distinct id) filter(where quality='PENDING')::int as "pendingReferences",
          count(*)::int as "totalRows" from scoped
      )
      select id,"valuationId",code,name,unit,serial,quality,currency,decimals,
        trim_scale(quantity)::text as quantity,trim_scale(known)::text as known,
        trim_scale(pending)::text as pending,trim_scale(average)::text as average,totals.*
      from scoped cross join totals order by code,serial,"valuationId"
      limit ${exportAll?10001:21} offset ${exportAll?0:(query.page-1)*20}`);
    const places = await tx.execute<{id:string; warehouseId:string; name:string; warehouse:string}>(sql`
      select l.id,w.id as "warehouseId",l.name,w.name as warehouse
      from warehouse_locations l join warehouses w on w.id=l.warehouse_id order by w.name,l.name,l.id`);
    const categories = await tx.execute<{id:string;name:string}>(sql`select id,name from product_categories order by name,id`);
    const visible = exportAll?rows:rows.slice(0,20);
    const manageable:string[] = [];
    if (includeManagement && !exportAll && inventoryAccess.manageCosts.every(p=>actor.permissions.includes(p))) {
      const records = await tx.select().from(values).where(inArray(values.id,visible.map(row=>row.valuationId)));
      for (const record of records) {
        const options = await valuationOptions(tx,record);
        if (options.correct || options.reconcile || options.entries.length) manageable.push(record.id);
      }
    }
    return {rows:visible,more:rows.length>20,places:places.rows,categories:categories.rows,manageable};
  });
}
