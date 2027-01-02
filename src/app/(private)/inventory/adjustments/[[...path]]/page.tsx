import { Suspense } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Help } from "@/components/help/Help";
import Link from "next/link";
import { z } from "zod";
import { PERMISSIONS } from "@/constants/permissions";
import { PrivateLayout } from "@/components/layout/PrivateLayout";
import { InventoryNav } from "@/components/inventory/InventoryNav";
import { InventoryFilters } from "@/components/inventory/InventoryFilters";
import { ClearInventoryFilters, InventorySearch, ListHeading, ListPagination } from "@/components/inventory/InventoryList";
import { AdjustmentEditor } from "@/components/inventory/AdjustmentEditor";
import { colombianDateTime } from "@/components/inventory/presentation";
import { requirePrivatePage } from "@/server/auth/private-page";
import { db } from "@/server/db";
import { adjustmentInventory, listAdjustments, newAdjustment } from "@/server/services/adjustment.service";
import { adjustmentFilters } from "@/validators/adjustment.validation";
import { AppError } from "@/server/errors/app-error";

export const metadata = {title:"Ajustes de inventario"};
const root = "/inventory/adjustments";
type Props = {
  params:Promise<{path?:string[]}>;
  searchParams:Promise<Record<string,string|string[]|undefined>>;
};

export default function Page(props:Props) {
  return <Suspense fallback={<p role="status">Consultando ajustes…</p>}><Adjustments {...props}/></Suspense>;
}

async function Adjustments({params,searchParams}:Props) {
  const {path=[]} = await params;
  const target = path[0];
  if (path.length>1 || (target && target!=="new" && !z.uuid().safeParse(target).success)) notFound();
  const access = await requirePrivatePage("/inventory",target==="new"?PERMISSIONS.INVENTORY_MANAGE_ADJUSTMENTS:undefined);
  const incoming = new Headers(await headers());
  const filters = adjustmentFilters.parse(await searchParams);
  const content = target ? await editor(target,incoming) : <Directory incoming={incoming} filters={filters}/>;
  return <PrivateLayout name={access.user.firstName+" "+access.user.lastName} navigation={access.navigation}>
    <section className="inventory-list grid min-w-0 gap-5">
      <InventoryNav current={root} permissions={access.permissions}/>
      {content}
    </section>
  </PrivateLayout>;
}

async function editor(target:string,incoming:Headers) {
  if (target==="new") return <AdjustmentEditor key="new" configuration={await newAdjustment(db,incoming)}/>;
  try {
    const detail = await adjustmentInventory(db,incoming,{action:"detail",id:target});
    if (detail.action!=="detail") notFound();
    return <AdjustmentEditor key={detail.doc.id+":"+detail.doc.version} detail={detail}
      configuration={detail.edit ? await newAdjustment(db,incoming) : {places:[],economic:false}}/>;
  } catch(error) {
    if (error instanceof AppError && error.statusCode===404) notFound();
    throw error;
  }
}

async function Directory({incoming,filters}:{incoming:Headers;filters:z.infer<typeof adjustmentFilters>}) {
  const data = await listAdjustments(db,incoming,filters);
  const href = (page:number)=>({pathname:root,query:{...filters,page}});
  return <>
    <ListHeading title="Ajustes de inventario">
      <Help topic="inventory-adjustments"/>
      {data.create && <Link href={root+"/new"} className="rounded-lg bg-primary px-4 py-2 font-medium text-surface">Nuevo ajuste</Link>}
    </ListHeading>
    <InventoryFilters key={JSON.stringify([filters.type,filters.status,filters.locationId])}>
      <InventorySearch label="Buscar" value={filters.search} placeholder="Consecutivo AJU"/>
      <label>Ubicación<select name="locationId" defaultValue={filters.locationId}>
        <option value="">Todas</option>{data.places.map(p=><option key={p.id} value={p.id}>{p.warehouse} · {p.name}</option>)}
      </select></label>
      <label>Estado<select name="status" defaultValue={filters.status}>
        <option value="">Todos</option><option value="DRAFT">Borrador</option><option value="CONFIRMED">Confirmado</option>
      </select></label>
      <label>Sentido<select name="type" defaultValue={filters.type}>
        <option value="">Todos</option><option value="ADJUSTMENT_IN">Entrada</option><option value="ADJUSTMENT_OUT">Salida</option>
      </select></label>
      <ClearInventoryFilters href={root}/>
    </InventoryFilters>
    <div className="overflow-x-auto rounded-xl border border-border bg-surface">
      <table className="w-full text-left text-sm">
        <thead><tr>{["Documento","Fecha","Bodega y ubicación","Modalidad","Estado","Responsable","Acciones"].map(label=>
          <th key={label} className="p-3" scope="col">{label}</th>)}</tr></thead>
        <tbody>{data.rows.map(row=><tr key={row.id} className="border-t border-border">
          <td className="whitespace-nowrap p-3 font-semibold">{row.code}</td>
          <td className="whitespace-nowrap p-3">{colombianDateTime(row.date).date}</td>
          <td className="p-3">{row.warehouse}<p className="text-secondary">{row.location}</p></td>
          <td className="p-3">{row.count?"Conteo · ":""}{row.type==="ADJUSTMENT_IN"?"Entrada":"Salida"}</td>
          <td className="p-3">{row.status==="DRAFT"?"Borrador":"Confirmado"}</td>
          <td className="p-3">{row.responsible}</td>
          <td className="p-3"><Link className="inventory-action whitespace-nowrap hover:underline" href={root+"/"+row.id}>Consultar</Link></td>
        </tr>)}</tbody>
      </table>
      {!data.rows.length && <p className="p-4">Sin ajustes para los filtros seleccionados.</p>}
    </div>
    <ListPagination page={filters.page} more={data.more} total={data.rows[0]?.total??0} href={href}/>
  </>;
}
