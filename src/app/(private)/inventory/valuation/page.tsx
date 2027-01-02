import Link from "next/link";
import { Help } from "@/components/help/Help";
import { Suspense } from "react";
import { ClearInventoryFilters, InventorySearch, ListHeading, ListPagination, ProductIdentity } from "@/components/inventory/InventoryList";
import { headers } from "next/headers";
import { inventoryAccess, PERMISSIONS } from "@/constants/permissions";
import { PrivateLayout } from "@/components/layout/PrivateLayout";
import { InventoryFilters } from "@/components/inventory/InventoryFilters";
import { InventoryNav } from "@/components/inventory/InventoryNav";
import { ExportInventory } from "@/components/inventory/ExportInventory";
import { formatMoney, formatQuantity } from "@/components/inventory/presentation";
import { requirePrivatePage } from "@/server/auth/private-page";
import { db } from "@/server/db";
import { readValuation, valuationQuery } from "@/server/services/inventory-valuation-query.service";

export const metadata = {title:"Valoración"};
type Props = {searchParams:Promise<Record<string,string|string[]|undefined>>};
const qualities = {DOCUMENTED:"Documentada",ESTIMATED:"Estimada",PENDING:"Pendiente"} as const;

export default function Page(props:Props) {
  return <Suspense fallback={<p role="status">Consultando valoración…</p>}><Valuation {...props}/></Suspense>;
}
async function Valuation({searchParams}:Props) {
  const access = await requirePrivatePage("/inventory",PERMISSIONS.INVENTORY_READ_COSTS);
  const query = valuationQuery.parse(await searchParams);
  const canManage = inventoryAccess.manageCosts.every(permission=>access.permissions.includes(permission));
  const data = await readValuation(db,new Headers(await headers()),query,false,canManage);
  const warehouses = [...new Map(data.places.map(p=>[p.warehouseId,p.warehouse])).entries()];
  const first = data.rows[0];
  const pageLink = (page:number)=>({pathname:"/inventory/valuation",query:{...query,page}});
  const filters = {...query,
    warehouseName:warehouses.find(([id])=>id===query.warehouse)?.[1],
    locationName:data.places.find(p=>p.id===query.location)?.name,
  };
  return <PrivateLayout name={access.user.firstName+" "+access.user.lastName} navigation={access.navigation}>
    <section className="inventory-list grid min-w-0 gap-5">
      <InventoryNav current="/inventory/valuation" permissions={access.permissions}/>
      <ListHeading title="Valoración"><Help topic="inventory-valuation"/><ExportInventory report="valuation" filters={filters}/></ListHeading>
      <InventoryFilters key={JSON.stringify([query.product,query.category,query.warehouse,query.location,query.quality])}>
        {query.product && <input type="hidden" name="product" value={query.product}/>}
        <InventorySearch label="Buscar producto" value={query.search}/>
        <label>Categoría <select name="category" defaultValue={query.category} className="rounded border p-2">
          <option value="">Todas</option>{data.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
        <label>Bodega <select name="warehouse" defaultValue={query.warehouse} className="rounded border p-2">
          <option value="">Todas</option>{warehouses.map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>Ubicación <select name="location" defaultValue={query.location} className="rounded border p-2">
          <option value="">Todas</option>{data.places.filter(p=>!query.warehouse||p.warehouseId===query.warehouse).map(p=>
            <option key={p.id} value={p.id}>{p.warehouse} · {p.name}</option>)}
        </select></label>
        <label>Calidad <select name="quality" defaultValue={query.quality} className="rounded border p-2">
          <option value="">Todas</option>{Object.entries(qualities).map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select></label>
        <ClearInventoryFilters href="/inventory/valuation"/>
      </InventoryFilters>
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-surface p-4">
        <p className="grid gap-1 text-secondary">Importe conocido <strong className="text-xl text-foreground">{first?.totalKnown != null?formatMoney(first.totalKnown,first.currency,first.decimals):"Sin importe determinable"}</strong></p>
        <p className="grid gap-1 text-secondary">Referencias pendientes <strong className="text-xl text-foreground">{first?.pendingReferences??0}</strong></p>
        {!!first?.pendingReferences && <p className="rounded-lg bg-warning-soft px-3 py-2 font-medium text-warning">Valoración incompleta</p>}
      </div>
      <p className="text-sm">El importe conocido puede ser parcial. El promedio ordinario es global por producto. Un importe geográfico sin base suficiente se muestra como pendiente.</p>
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead><tr>{["Producto","Serie","Cantidad","Calidad","Costo unitario","Importe conocido","Cantidad pendiente",...(canManage?["Acciones"]:[])].map(title=>
            <th key={title} scope="col" className={"p-3 "+(["Cantidad","Costo unitario","Importe conocido","Cantidad pendiente"].includes(title)?"text-right":"")}>{title}</th>)}</tr></thead>
          <tbody>{data.rows.map(r=><tr key={r.valuationId} className="border-t border-border">
            <td className="p-3"><ProductIdentity code={r.code} name={r.name}/></td>
            <td className="whitespace-nowrap p-3">{r.serial??"—"}</td>
            <td className="whitespace-nowrap p-3 text-right tabular-nums">{formatQuantity(r.quantity)} {r.unit}</td>
            <td className="whitespace-nowrap p-3"><span className={"rounded-md px-2 py-1 "+(r.quality==="PENDING"?"bg-warning-soft text-warning":r.quality==="ESTIMATED"?"bg-background text-secondary":"bg-success-soft text-success")}>{qualities[r.quality as keyof typeof qualities]}</span></td>
            {[r.average===null?"—":formatMoney(r.average,r.currency,r.decimals),r.known===null?"—":formatMoney(r.known,r.currency,r.decimals),
              r.pending===null?"Sin desglose":formatQuantity(r.pending)].map((v,i)=><td key={i} className="whitespace-nowrap p-3 text-right tabular-nums">{v}</td>)}
            {canManage && <td className="whitespace-nowrap p-3">{data.manageable.includes(r.valuationId) ?
              <Link className="inventory-action hover:underline" href={"/inventory/valuation/"+r.valuationId}>Gestionar valoración</Link> : "Sin operación aplicable"}</td>}
          </tr>)}</tbody>
        </table>
        {!data.rows.length && <p className="p-4">Sin valoraciones para los filtros seleccionados.</p>}
      </div>
      <ListPagination page={query.page} more={data.more} total={first?.totalRows??0} href={pageLink}/>
    </section>
  </PrivateLayout>;
}
