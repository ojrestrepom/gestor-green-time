import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";
import type { SessionDb } from "../auth/session";
import { inventoryTransaction } from "./inventory.service";
import { inventoryAccess } from "@/constants/permissions";
import { authorization } from "../auth/request-authorization";
import { economicOperation } from "./inventory-cost.service";

export const historyQuery = z.object({
  product: z.uuid().optional().catch(undefined),
  search: z.string().trim().max(254).catch(""),
  warehouse: z.uuid().optional().catch(undefined),
  location: z.uuid().optional().catch(undefined),
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
  type: z.enum(["INITIAL", "ADJUSTMENT_IN", "ADJUSTMENT_OUT", "TRANSFER"]).optional().catch(undefined),
  unit: z.uuid().optional().catch(undefined),
  valuation: z.literal("yes").optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(1000000).catch(1),
});

type HistoryQuery = z.infer<typeof historyQuery>;
type Movement = {
  resultCount:number; id: string; productCode:string; productName:string; documentId: string; document: string; type: string; confirmedAt: string;
  warehouse: string; location: string; quantity: string; balance: string; responsible: string; reason: string | null;
};

export function readHistory(db: SessionDb, headers: Headers, query: HistoryQuery, exportAll = false) {
  return inventoryTransaction(db, headers, async (tx, actorId) => {
    const product = await tx.execute<{code:string;name:string;serialized:boolean}>(sql`
      select current_code as code,name,requires_serial_number as serialized from products where id=${query.product??null} and tracks_inventory`);
    if (query.product && !product.rows.length) return null;
    if (query.unit && !query.product) return null;
    const series = query.unit ? (await tx.execute<{number:string; current:boolean; registeredAt:string; reason:string|null}>(sql`
      select serial_number as number,is_current as current,created_at::text as "registeredAt",reason from inventory_serial_numbers
      where unit_id=${query.unit} and product_id=${query.product??null} order by created_at,id`)).rows : [];
    if (query.unit && !series.length) return null;
    const unit = query.unit ? (await tx.execute<{createdAt:string;status:string;warehouse:string|null;location:string|null;origin:string|null;originId:string|null;originType:string|null}>(sql`
      select u.created_at::text as "createdAt",u.status,w.name as warehouse,l.name as location,
        origin.code as origin,origin.id as "originId",origin.type as "originType"
      from inventory_units u left join warehouse_locations l on l.id=u.location_id
      left join warehouses w on w.id=l.warehouse_id
      left join lateral (
        select d.id,d.code,d.type from inventory_movement_units x join inventory_movements m on m.id=x.movement_id
        join inventory_lines il on il.id=m.line_id join inventory_documents d on d.id=il.document_id
        where x.unit_id=u.id order by d.confirmed_at,m.version,m.id limit 1
      ) origin on true where u.id=${query.unit}`)).rows[0] : undefined;
    const { rows } = await tx.execute<Movement>(sql`
      select count(*) over()::int as "resultCount",m.id,p.current_code as "productCode",p.name as "productName",d.id as "documentId",d.code as document,d.type,d.confirmed_at::text as "confirmedAt",
        w.name as warehouse,l.name as location,case when ${query.unit ?? null}::uuid is null then trim_scale(m.quantity)::text else sign(m.quantity)::text end as quantity,
        trim_scale(m.balance_after)::text as balance,u.name as responsible,d.reason
      from inventory_movements m join inventory_lines il on il.id=m.line_id
      join products p on p.id=m.product_id join inventory_documents d on d.id=il.document_id join users u on u.id=d.confirmed_by
      join warehouse_locations l on l.id=m.location_id join warehouses w on w.id=l.warehouse_id
      where (${query.product??null}::uuid is null or m.product_id=${query.product??null})
        and (strpos(upper(p.name),upper(${query.search}))>0 or exists (
          select from product_codes pc where pc.product_id=p.id and strpos(upper(pc.code),upper(${query.search}))>0))
        and (${query.unit ?? null}::uuid is null or exists (
          select from inventory_movement_units x where x.movement_id=m.id and x.unit_id=${query.unit ?? null}::uuid
        ))
        and (${query.warehouse ?? null}::uuid is null or w.id=${query.warehouse ?? null}::uuid)
        and (${query.location ?? null}::uuid is null or l.id=${query.location ?? null}::uuid)
        and (${query.type ?? null}::text is null or d.type=${query.type ?? null})
        and (${query.from ?? null}::date is null or (d.confirmed_at at time zone 'America/Bogota')::date >= ${query.from ?? null}::date)
        and (${query.to ?? null}::date is null or (d.confirmed_at at time zone 'America/Bogota')::date <= ${query.to ?? null}::date)
      order by d.confirmed_at desc,m.version desc,m.id limit ${exportAll ? 10001 : 21} offset ${exportAll ? 0 : (query.page-1)*20}`);
    const places = exportAll ? [] : (await tx.execute<{id:string;warehouseId:string;name:string;warehouse:string}>(sql`
      select l.id,w.id as "warehouseId",l.name,w.name as warehouse from warehouse_locations l
      join warehouses w on w.id=l.warehouse_id order by w.name,l.name,l.id`)).rows;
    if (exportAll) return {product:product.rows[0], rows, more:false, places, series, unit, canReadCosts:false};
    const actor = await authorization(tx, headers).requireAllPermissions(inventoryAccess.read);
    const canReadCosts = !query.unit && inventoryAccess.readCosts.every(permission => actor.permissions.includes(permission));
    if (!query.product || !canReadCosts || query.valuation !== "yes") {
      return { product:product.rows[0], rows:rows.slice(0,20), more:rows.length>20, places, series, unit, canReadCosts };
    }
    const valuation = await economicOperation(tx, {
      action:"valuation", productId:query.product, warehouseId:query.warehouse, locationId:query.location,
    }, actorId);
    if (valuation.action !== "valuation") throw new Error("Valoración no disponible.");
    const currency = await tx.execute<{code:string; decimalPlaces:number}>(sql`select code,decimal_places as "decimalPlaces" from currencies where is_base`);
    const serials = await tx.execute<{id:string; number:string}>(sql`
      select unit_id as id,serial_number as number from inventory_serial_numbers
      where product_id=${query.product??null} and is_current
    `);
    const names = new Map(serials.rows.map(serial=>[serial.id,serial.number]));
    return {
      product:product.rows[0], rows:rows.slice(0,20), more:rows.length>20, places, series, unit, canReadCosts,
      valuation:{...valuation.total, currency:currency.rows[0]?.code, decimalPlaces:currency.rows[0]?.decimalPlaces, average:valuation.rows.find(row=>!row.unitId)?.average,
        details:valuation.rows.map(row=>({
          serial:row.unitId ? names.get(row.unitId) : undefined, amount:row.amount, quality:row.quality,
          quantity:row.quantity, pending:row.pendingQuantity, reconciliation:row.needsReconciliation,
        }))},
    };
  });
}
