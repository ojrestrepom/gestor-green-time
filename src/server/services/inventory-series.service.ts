import "server-only";
import { sql } from "drizzle-orm";
import { z } from "zod";
import type { SessionDb } from "../auth/session";
import { inventoryTransaction } from "./inventory.service";

export const seriesQuery = z.object({
  product:z.uuid().optional().catch(undefined),
  warehouse:z.uuid().optional().catch(undefined),
  location:z.uuid().optional().catch(undefined),
  status:z.enum(["IN_STOCK","OUT_OF_STOCK"]).optional().catch(undefined),
  search:z.string().trim().max(254).catch(""),
  page:z.coerce.number().int().min(1).max(1000000).catch(1),
});
type Series = {resultCount:number;id:string; productId:string; productCode:string; productName:string; number:string; status:string; warehouse:string|null; location:string|null};


export function readSeries(db:SessionDb, headers:Headers, query:z.infer<typeof seriesQuery>, exportAll=false) {
  return inventoryTransaction(db,headers,async tx=>{
    const {rows} = await tx.execute<Series>(sql`
    select count(*) over()::int as "resultCount",u.id,p.id as "productId",p.current_code as "productCode",p.name as "productName",s.serial_number as number,u.status,w.name as warehouse,l.name as location
    from inventory_units u join inventory_serial_numbers s on s.unit_id=u.id and s.is_current
    join products p on p.id=u.product_id
    left join warehouse_locations l on l.id=u.location_id left join warehouses w on w.id=l.warehouse_id
    where (${query.product ?? null}::uuid is null or u.product_id=${query.product ?? null}::uuid) and (${query.warehouse??null}::uuid is null or w.id=${query.warehouse??null})
      and (${query.location??null}::uuid is null or l.id=${query.location??null})
      and (${query.status??null}::text is null or u.status=${query.status??null}) and (
      strpos(upper(p.name),upper(${query.search}))>0 or exists (
        select from product_codes pc where pc.product_id=p.id and strpos(upper(pc.code),upper(${query.search}))>0
      ) or exists (
      select from inventory_serial_numbers historical where historical.unit_id=u.id
      and strpos(upper(historical.serial_number), upper(${query.search}))>0
    )) order by p.current_code,s.serial_number,u.id limit ${exportAll ? 10001 : 21} offset ${exportAll ? 0 : (query.page-1)*20}`);
    const places = exportAll ? [] : (await tx.execute<{id:string;warehouseId:string;name:string;warehouse:string}>(sql`
      select l.id,w.id as "warehouseId",l.name,w.name as warehouse from warehouse_locations l
      join warehouses w on w.id=l.warehouse_id order by w.name,l.name,l.id`)).rows;
    const products = exportAll ? [] : (await tx.execute<{id:string;code:string;name:string}>(sql`
      select id,current_code as code,name from products where requires_serial_number order by current_code,id`)).rows;
    return {rows,places,products};
  });

}
