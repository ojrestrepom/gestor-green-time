import { Suspense } from "react";
import { ClearInventoryFilters, InventorySearch, ListHeading, ListPagination, ProductIdentity } from "@/components/inventory/InventoryList";
import { InventoryFilters } from "@/components/inventory/InventoryFilters";
import { InventoryNav } from "@/components/inventory/InventoryNav";
import { ExportInventory } from "@/components/inventory/ExportInventory";
import { Help } from "@/components/help/Help";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { PrivateLayout } from "@/components/layout/PrivateLayout";
import { requirePrivatePage } from "@/server/auth/private-page";
import { db } from "@/server/db";
import { formatMoney, formatQuantity, colombianDateTime } from "@/components/inventory/presentation";
import { readHistory, historyQuery } from "@/server/services/inventory-history.service";

export const metadata = { title: "Kardex" };
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const types: Record<string,string> = {
  INITIAL: "Inicial", ADJUSTMENT_IN: "Ajuste de entrada", ADJUSTMENT_OUT: "Ajuste de salida", TRANSFER: "Transferencia",
};

export default function HistoryPage(props: Props) {
  return <Suspense fallback={<p role="status">Consultando Kardex…</p>}><History {...props}/></Suspense>;
}

async function History({searchParams}: Props) {
  const access = await requirePrivatePage("/inventory");
  const parsed = historyQuery.safeParse(await searchParams);
  if (!parsed.success) notFound();
  const query = parsed.data;
  const data = await readHistory(db, new Headers(await headers()), query);
  if (!data) notFound();
  if (query.location && !data.places.some(place=>place.id===query.location && (!query.warehouse || place.warehouseId===query.warehouse))) {
    const canonical = new URLSearchParams();
    for (const [name,value] of Object.entries(query)) if (name!=="location" && name!=="page" && value) canonical.set(name,String(value));
    redirect("/inventory/history?"+canonical.toString());
  }
  const pageLink = (page: number) => ({pathname:"/inventory/history",query:{...query,page}});
  const warehouses = [...new Map(data.places.map(place=>[place.warehouseId,place.warehouse])).entries()];
  return <PrivateLayout name={access.user.firstName+" "+access.user.lastName} navigation={access.navigation}>
    <section className="inventory-list grid min-w-0 gap-5">
      <InventoryNav current="/inventory/history" permissions={access.permissions}/>
      {data.product?.serialized && <Link className="underline" href={{pathname:"/inventory/series",query:{product:query.product}}}>Números de serie del producto</Link>}
      <ListHeading title={query.unit ? "Historial · "+data.series.find(item=>item.current)?.number : data.product ? "Kardex · "+data.product.code : "Kardex"}>
        <Help topic={query.unit?"inventory-series":"inventory-history"}/>
        <ExportInventory report="history" filters={query}/>
      </ListHeading>
      {data.unit && <section className="grid gap-2 rounded-xl border border-border bg-surface p-4">
        {data.product && <ProductIdentity code={data.product.code} name={data.product.name}/>}
        <p className="font-semibold">{data.unit.status==="IN_STOCK"?`En existencias · ${data.unit.warehouse} · ${data.unit.location}`:"Fuera de existencias"}</p>
        <p>Registrada el {colombianDateTime(data.unit.createdAt).date}</p>
        {data.unit.origin && <p>Documento de origen · {data.unit.originType!=="TRANSFER"?<Link className="underline" href={(data.unit.originType==="INITIAL"?"/inventory/initial/":"/inventory/adjustments/")+data.unit.originId}>{data.unit.origin}</Link>:data.unit.origin}</p>}
        <ul>{data.series.map(s=><li key={s.number}>{s.number} · {s.current?"Vigente":"Anterior"} · {colombianDateTime(s.registeredAt).date}{s.reason && " · "+s.reason}</li>)}</ul>
      </section>}
      {query.product && data.canReadCosts && <Link className="underline" href={{pathname:"/inventory/history",query:{...query,valuation:query.valuation ? undefined : "yes"}}}>{query.valuation ? "Ocultar valoración" : "Consultar valoración"}</Link>}
      {data.valuation && <><Valuation value={data.valuation}/><ExportInventory report="valuation" filters={query}/></>}
      <InventoryFilters key={JSON.stringify([query.product,query.unit,query.warehouse,query.location,query.from,query.to,query.type])}>
        {query.valuation && <input name="valuation" type="hidden" value={query.valuation}/>}
        {query.unit && <input name="unit" type="hidden" value={query.unit}/>}
        {query.product ? <><input name="product" type="hidden" value={query.product}/>{!query.unit && <Link href="/inventory/history" className="inventory-action">Todos los productos</Link>}</> :
          <InventorySearch label="Buscar producto" value={query.search}/>}
        <label>Bodega <select name="warehouse" defaultValue={query.warehouse}><option value="">Todas</option>
          {warehouses.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
        <label>Ubicación <select name="location" defaultValue={query.location}><option value="">Todas</option>
          {data.places.filter(p=>!query.warehouse||p.warehouseId===query.warehouse).map(p=><option key={p.id} value={p.id}>{p.warehouse} · {p.name}</option>)}</select></label>
        <label>Desde <input name="from" type="date" defaultValue={query.from}/></label>
        <label>Hasta <input name="to" type="date" defaultValue={query.to}/></label>
        <label>Tipo <select name="type" defaultValue={query.type}><option value="">Todos</option>
          {Object.entries(types).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select></label>
        <ClearInventoryFilters href={{pathname:"/inventory/history",query:{product:query.product,unit:query.unit}}}/>
      </InventoryFilters>
      {!query.unit && <p className="text-sm text-secondary">Un conteo en cero se consulta en el documento inicial.</p>}
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm"><thead><tr>
          {["Fecha","Documento","Producto","Tipo","Bodega y ubicación","Entrada","Salida",...(query.unit?[]:["Saldo en ubicación"]),"Responsable","Motivo"].map(title=>
            <th scope="col" key={title} className={"p-3 "+(["Entrada","Salida","Saldo en ubicación"].includes(title)?"text-right":"")}>{title}</th>)}
        </tr></thead><tbody>{data.rows.map(row=><tr key={row.id} className="border-t border-border">
          <td className="whitespace-nowrap p-3">{colombianDateTime(row.confirmedAt).date}<br/>{colombianDateTime(row.confirmedAt).time}</td>
          <td className="whitespace-nowrap p-3"><Link href={(row.type==="TRANSFER"?"/inventory/transfers/":row.type==="INITIAL"?"/inventory/initial/":"/inventory/adjustments/")+row.documentId} className="inventory-action hover:underline">{row.document}</Link></td>
          <td className="p-3"><ProductIdentity code={row.productCode} name={row.productName}/></td>
          <td className="p-3">{types[row.type]}</td><td className="min-w-36 p-3"><p>{row.warehouse}</p><p className="text-secondary">{row.location}</p></td>
          {[row.quantity.startsWith("-")?null:row.quantity,row.quantity.startsWith("-")?row.quantity.slice(1):null,
            ...(query.unit?[]:[row.balance])].map((value,index)=><td key={index} className="whitespace-nowrap p-3 text-right tabular-nums">{formatQuantity(value)}</td>)}
          <td className="p-3">{row.responsible}</td><td className="p-3">{row.reason??"—"}</td>
        </tr>)}</tbody></table>
        {!data.rows.length && <p className="p-4">Sin movimientos para los filtros seleccionados.</p>}
      </div>
      <ListPagination page={query.page} more={data.more} total={data.rows[0]?.resultCount??0} href={pageLink}/>
    </section>
  </PrivateLayout>;
}

function Valuation({value}: {value: NonNullable<NonNullable<Awaited<ReturnType<typeof readHistory>>>["valuation"]>}) {
  return <section className="grid gap-2 rounded-xl border border-border p-4">
    <h2 className="font-semibold">Valoración del producto</h2>
    {value.currency && value.amount !== null ? <p>Importe valorado · {formatMoney(value.amount,value.currency,value.decimalPlaces)}</p> :
      <p>Valoración completa pendiente o sin saldo en el alcance consultado.</p>}
    {value.currency && value.amount === null && value.knownAmount !== null &&
      <p>Importe conocido parcial · {formatMoney(value.knownAmount,value.currency,value.decimalPlaces)}</p>}
    {value.pendingQuantity !== null && <p>Unidades pendientes de valorar · {value.pendingQuantity}</p>}
    {value.currency && value.average && <p>Promedio global por unidad · {formatMoney(value.average,value.currency,value.decimalPlaces)}</p>}
    <ul className="divide-y divide-border">{value.details.map(row=><li key={row.serial??"global"} className="py-2">
      {row.serial??"Referencia"} · {row.quantity} unidades · {row.quality==="ESTIMATED"?"Estimado":row.quality==="DOCUMENTED"?"Documentado":"Pendiente"}
      {row.amount && value.currency && " · "+formatMoney(row.amount,value.currency,value.decimalPlaces)}
      {row.reconciliation && " · Requiere conciliación"}
    </li>)}</ul>
  </section>;
}
