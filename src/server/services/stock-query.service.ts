import "server-only";

import { PERMISSIONS } from "@/constants/permissions";
import { authorization } from "../auth/request-authorization";
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { SessionDb } from "../auth/session";
import { inventoryTransaction } from "./inventory.service";

export const stockQuery = z.object({
  search: z.string().trim().max(254).catch(""),
  category: z.uuid().optional().catch(undefined),
  warehouse: z.uuid().optional().catch(undefined),
  location: z.uuid().optional().catch(undefined),
  product: z.uuid().optional().catch(undefined),
  state: z.enum(["positive", "zero", "pending"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(1000000).catch(1),
});

type Query = z.infer<typeof stockQuery>;
type Stock = {
  id: string; code: string; name: string; unit: string; category: string;
  internal: string; external: string; total: string; scoped: string;
  primaryImageId:string|null; resultCount:number; minimum: string | null; below: boolean; counted: boolean;
};

export function readStock(db: SessionDb, headers: Headers, query: Query, exportAll = false) {
  return inventoryTransaction(db, headers, async tx => {
    const actor = exportAll ? undefined : await authorization(tx,headers).requireAllPermissions([PERMISSIONS.INVENTORY_READ]);
    const images = actor?.permissions.includes(PERMISSIONS.PRODUCTS_READ)
      ? sql`(select f.id from product_files f where f.product_id=stock.id and f.is_primary)` : sql`null::uuid`;
    const term = query.search.toUpperCase();
    const scoped = sql`(${query.warehouse ?? null}::uuid is null or w.id = ${query.warehouse ?? null}::uuid)
      and (${query.location ?? null}::uuid is null or l.id = ${query.location ?? null}::uuid)`;
    const state = query.state === "positive" ? sql`scoped > 0`
      : query.state === "zero" ? sql`scoped = 0 and counted`
      : query.state === "pending" ? sql`not counted` : sql`true`;
    const { rows } = await tx.execute<Stock>(sql`
      with recorded as (
        select product_id,location_id from inventory_balances
        union
        select product_id,location_id from inventory_initializations
      ), stock as (
        select p.id, p.current_code as code, p.name, u.symbol as unit, c.name as category,
          coalesce(sum(b.quantity) filter (where w.kind = 'PHYSICAL'), 0) as internal,
          coalesce(sum(b.quantity) filter (where w.kind = 'VIRTUAL'), 0) as external,
          coalesce(sum(b.quantity), 0) as total,
          coalesce(sum(b.quantity) filter (where ${scoped}), 0) as scoped,
          coalesce(bool_or(r.location_id is not null and ${scoped}), false) as counted,
          p.minimum_stock as minimum
        from products p
        join units_of_measure u on u.id = p.base_unit_id
        join product_categories c on c.id = p.category_id
        left join recorded r on r.product_id = p.id
        left join warehouse_locations l on l.id = r.location_id
        left join warehouses w on w.id = l.warehouse_id
        left join inventory_balances b on b.product_id = p.id and b.location_id = l.id
        where p.tracks_inventory and (${query.category??null}::uuid is null or p.category_id=${query.category??null}) and (${query.product ?? null}::uuid is null or p.id = ${query.product ?? null}::uuid)
          and (strpos(upper(p.name), ${term}) > 0 or exists (
            select from product_codes pc where pc.product_id = p.id and strpos(upper(pc.code), ${term}) > 0
          ))
        group by p.id, u.symbol, c.name
      )
      select id, code, name, unit, category, ${images} as "primaryImageId", count(*) over()::int as "resultCount", trim_scale(internal)::text as internal,
        trim_scale(external)::text as external, trim_scale(total)::text as total,
        trim_scale(scoped)::text as scoped, trim_scale(minimum)::text as minimum,
        coalesce(internal < minimum, false) as below, counted
      from stock where ${state} order by code, id limit ${exportAll ? 10001 : 21} offset ${exportAll ? 0 : (query.page-1)*20}`);
    const places = await tx.execute<{id:string; warehouseId:string; name:string; warehouse:string}>(sql`
      select l.id, w.id as "warehouseId", l.name, w.name as warehouse
      from warehouse_locations l join warehouses w on w.id=l.warehouse_id
      order by w.name, w.id, l.name, l.id`);
    const locations = query.product && !exportAll ? (await tx.execute<{
      id:string; warehouseId:string; warehouse:string; location:string; quantity:string|null;
    }>(sql`
      select l.id,w.id as "warehouseId",w.name as warehouse,l.name as location,
        case when b.location_id is not null or i.location_id is not null then trim_scale(coalesce(b.quantity,0))::text end as quantity
      from warehouse_locations l join warehouses w on w.id=l.warehouse_id
      left join inventory_balances b on b.location_id=l.id and b.product_id=${query.product}
      left join inventory_initializations i on i.location_id=l.id and i.product_id=${query.product}
      order by w.name,l.name,w.id,l.id
    `)).rows : [];
    const categories = exportAll ? [] : (await tx.execute<{id:string;name:string}>(sql`select id,name from product_categories order by name,id`)).rows;
    return { categories, rows: exportAll ? rows : rows.slice(0,20), more: rows.length > 20, places: places.rows, locations };
  });
}
