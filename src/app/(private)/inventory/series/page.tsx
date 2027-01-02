import { Suspense } from "react";
import { Help } from "@/components/help/Help";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ClearInventoryFilters, InventorySearch, ListHeading, ListPagination, ProductIdentity } from "@/components/inventory/InventoryList";
import { InventoryFilters } from "@/components/inventory/InventoryFilters";
import { InventoryNav } from "@/components/inventory/InventoryNav";
import { ExportInventory } from "@/components/inventory/ExportInventory";
import { PrivateLayout } from "@/components/layout/PrivateLayout";
import { requirePrivatePage } from "@/server/auth/private-page";
import { db } from "@/server/db";
import { readSeries, seriesQuery } from "@/server/services/inventory-series.service";

export const metadata = {title:"Números de serie"};
type Props = {searchParams:Promise<Record<string,string|string[]|undefined>>};
export default function SeriesPage(props:Props) {
  return <Suspense fallback={<p role="status">Consultando series…</p>}><SeriesList {...props}/></Suspense>;
}

async function SeriesList({searchParams}:Props) {
  const access = await requirePrivatePage("/inventory");
  const parsed = seriesQuery.safeParse(await searchParams);
  if (!parsed.success) notFound();
  const query = parsed.data;
  const {rows,places,products} = await readSeries(db,new Headers(await headers()),query);
  const warehouses = [...new Map(places.map(place=>[place.warehouseId,place.warehouse])).entries()];
  const pageLink = (page:number)=>({pathname:"/inventory/series",query:{...query,page}});
  return <PrivateLayout name={access.user.firstName+" "+access.user.lastName} navigation={access.navigation}>
    <section className="inventory-list grid min-w-0 gap-5">
      <InventoryNav current="/inventory/series" permissions={access.permissions}/>
      <ListHeading title="Números de serie"><Help topic="inventory-series"/><ExportInventory report="series" filters={query}/></ListHeading>
      <InventoryFilters key={JSON.stringify([query.product,query.warehouse,query.location,query.status])}>
        <label>Producto <select name="product" defaultValue={query.product}><option value="">Todos</option>{products.map(p=><option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select></label>
        <label>Bodega <select name="warehouse" defaultValue={query.warehouse}><option value="">Todas</option>{warehouses.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
        <label>Ubicación <select name="location" defaultValue={query.location}><option value="">Todas</option>{places.filter(p=>!query.warehouse||p.warehouseId===query.warehouse).map(p=><option key={p.id} value={p.id}>{p.warehouse} · {p.name}</option>)}</select></label>
        <label>Estado <select name="status" defaultValue={query.status}><option value="">Todos</option><option value="IN_STOCK">En existencias</option><option value="OUT_OF_STOCK">Fuera de existencias</option></select></label>
        <InventorySearch label="Buscar serie" value={query.search} placeholder="Serie vigente, anterior o producto"/>
        <ClearInventoryFilters href="/inventory/series"/>
      </InventoryFilters>
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead><tr>{["Serie vigente","Producto","Bodega","Ubicación","Estado","Historial"].map(title=><th className="p-3" key={title} scope="col">{title}</th>)}</tr></thead>
          <tbody>{rows.slice(0,20).map(row=><tr key={row.id} className="border-t border-border">
            <td className="whitespace-nowrap p-3 font-semibold">{row.number}</td>
            <td className="p-3"><ProductIdentity code={row.productCode} name={row.productName}/></td>
            <td className="p-3">{row.warehouse??"—"}</td><td className="p-3">{row.location??"—"}</td>
            <td className="whitespace-nowrap p-3">{row.status==="IN_STOCK"?"En existencias":"Fuera de existencias"}</td>
            <td className="whitespace-nowrap p-3"><Link className="inventory-action hover:underline" href={{pathname:"/inventory/history",query:{product:row.productId,unit:row.id}}}>Historial individual</Link></td>
          </tr>)}</tbody>
        </table>
        {!rows.length && <p className="p-4">Sin series para los filtros seleccionados.</p>}
      </div>
      <ListPagination page={query.page} more={rows.length>20} total={rows[0]?.resultCount??0} href={pageLink}/>
    </section>
  </PrivateLayout>;
}
