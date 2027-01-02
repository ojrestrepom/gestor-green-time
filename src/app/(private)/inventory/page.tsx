import { Suspense } from "react";
import { LocationStock } from "@/components/inventory/LocationStock";
import { InventoryNav } from "@/components/inventory/InventoryNav";
import { ExportInventory } from "@/components/inventory/ExportInventory";
import { StockFilters } from "@/components/inventory/StockFilters";
import { Help } from "@/components/help/Help";
import Link from "next/link";
import { ListHeading, ListPagination, ProductIdentity } from "@/components/inventory/InventoryList";
import { formatQuantity } from "@/components/inventory/presentation";
import { headers } from "next/headers";
import { PrivateLayout } from "@/components/layout/PrivateLayout";
import { requirePrivatePage } from "@/server/auth/private-page";
import { db } from "@/server/db";
import { readStock, stockQuery } from "@/server/services/stock-query.service";

export const metadata = { title: "Existencias" };
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function InventoryPage({ searchParams }: Props) {
  return <Suspense fallback={<p role="status">Consultando existencias…</p>}>
    <StockPage searchParams={searchParams} />
  </Suspense>;
}

async function StockPage({ searchParams }: Props) {
  const access = await requirePrivatePage("/inventory");
  const query = stockQuery.parse(await searchParams);
  const { rows, more, places, locations, categories } = await readStock(db, new Headers(await headers()), query);
  const geographic = !!(query.warehouse || query.location);
  const pageLink = (page: number) => ({
    pathname: "/inventory",
    query: { ...query, page },
  });

  return <PrivateLayout navigation={access.navigation} name={access.user.firstName+" "+access.user.lastName}>
    <section className="inventory-list grid min-w-0 gap-5">
      <InventoryNav current="/inventory" permissions={access.permissions}/>
      <ListHeading title="Existencias"><Help topic="inventory-stock"/><ExportInventory report="stock" filters={query}/></ListHeading>
      <StockFilters key={JSON.stringify([query.warehouse,query.location,query.state,query.product,query.category])} query={query} places={places} categories={categories}/>
      <p className="text-sm">El mínimo se compara con el saldo interno consolidado. Selecciona una ubicación para comprobar si esa combinación está pendiente de conteo.</p>
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="bg-background"><tr>{["Producto","Categoría","Unidad","Internas","Externas","Total","Mínimo",...(geographic?["Saldo consultado"]:[]),"Estado","Historial"].map(label=>
            <th key={label} scope="col" className={"p-3 "+(["Internas","Externas","Total","Mínimo","Saldo consultado"].includes(label)?"text-right":"")}>{label}</th>)}</tr></thead>
          <tbody>{rows.map(row=><tr key={row.id} className="border-t border-border">
            <td className="p-3"><Link className="inventory-action hover:underline" href={{pathname:"/inventory",query:{...query,product:row.id,page:1}}}>
              <ProductIdentity code={row.code} name={row.name} id={row.id} image={row.primaryImageId}/>
            </Link></td>
            <td className="p-3">{row.category}</td><td className="p-3">{row.unit}</td>
            {[row.internal,row.external,row.total,row.minimum,...(geographic?[row.counted?row.scoped:null]:[])].map((value,index)=>
              <td key={index} className="whitespace-nowrap p-3 text-right tabular-nums">{formatQuantity(value)}</td>)}
            <td className="whitespace-nowrap p-3">{row.scoped!=="0"?"Con existencias":row.counted?"Sin existencias":"Pendiente de conteo"}
              {row.below && <strong className="block text-amber-800">Bajo mínimo</strong>}</td>
            <td className="p-3"><Link className="inventory-action whitespace-nowrap hover:underline" href={{pathname:"/inventory/history",query:{product:row.id,warehouse:query.warehouse,location:query.location}}}>Kardex</Link></td>
          </tr>)}</tbody>
        </table>
        {!rows.length && <p className="p-4">Sin resultados para los filtros seleccionados.</p>}
      </div>
      {query.product && locations.length>0 && <section className="rounded-xl border border-border p-4">
        <h2 className="font-semibold">Detalle por ubicación</h2>
        <LocationStock locations={locations} unit={rows[0]?.unit??""}/>
      </section>}
      <ListPagination page={query.page} more={more} total={rows[0]?.resultCount??0} href={pageLink}/>
    </section>
  </PrivateLayout>;
}
