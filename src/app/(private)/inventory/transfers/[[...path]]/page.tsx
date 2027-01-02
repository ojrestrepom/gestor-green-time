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
import { TransferEditor } from "@/components/inventory/TransferEditor";
import { colombianDateTime } from "@/components/inventory/presentation";
import { requirePrivatePage } from "@/server/auth/private-page";
import { db } from "@/server/db";
import { transferInventory, listTransfers, newTransfer } from "@/server/services/transfer.service";
import { transferFilters } from "@/validators/transfer.validation";
import { AppError } from "@/server/errors/app-error";

export const metadata = {title:"Transferencias"};
const root = "/inventory/transfers";
type Props = {
  params:Promise<{path?:string[]}>;
  searchParams:Promise<Record<string,string|string[]|undefined>>;
};

export default function Page(props:Props) {
  return <Suspense fallback={<p role="status">Consultando transferencias…</p>}><Transfers {...props}/></Suspense>;
}

async function Transfers({params,searchParams}:Props) {
  const {path=[]} = await params;
  const target = path[0];
  if (path.length>1 || (target && target!=="new" && !z.uuid().safeParse(target).success)) notFound();
  const access = await requirePrivatePage("/inventory",target==="new"?PERMISSIONS.INVENTORY_MANAGE_TRANSFERS:undefined);
  const incoming = new Headers(await headers());
  const filters = transferFilters.parse(await searchParams);
  const content = target ? await editor(target,incoming) : <Directory incoming={incoming} filters={filters}/>;
  return <PrivateLayout name={access.user.firstName+" "+access.user.lastName} navigation={access.navigation}>
    <section className="inventory-list grid min-w-0 gap-5">
      <InventoryNav current={root} permissions={access.permissions}/>
      {content}
    </section>
  </PrivateLayout>;
}

async function editor(target:string,incoming:Headers) {
  if (target==="new") return <TransferEditor key="new" places={await newTransfer(db,incoming)}/>;
  try {
    const detail = await transferInventory(db,incoming,{action:"detail",id:target});
    if (detail.action!=="detail") notFound();
    return <TransferEditor key={detail.doc.id+":"+detail.doc.version} detail={detail}
      places={detail.edit ? await newTransfer(db,incoming) : []}/>;
  } catch(error) {
    if (error instanceof AppError && error.statusCode===404) notFound();
    throw error;
  }
}

async function Directory({incoming,filters}:{incoming:Headers;filters:z.infer<typeof transferFilters>}) {
  const data = await listTransfers(db,incoming,filters);
  const href = (page:number)=>({pathname:root,query:{...filters,page}});
  return <>
    <ListHeading title="Transferencias">
      <Help topic="inventory-transfers"/>
      {data.create && <Link href={root+"/new"} className="rounded-lg bg-primary px-4 py-2 font-medium text-surface">Nueva transferencia</Link>}
    </ListHeading>
    <InventoryFilters key={JSON.stringify([filters.status,filters.origin,filters.destination])}>
      <InventorySearch label="Buscar" value={filters.search} placeholder="Consecutivo TRA"/>
      <label>Origen<select name="origin" defaultValue={filters.origin}>
        <option value="">Todos</option>{data.places.map(p=><option key={p.id} value={p.id}>{p.warehouse} · {p.name}</option>)}
      </select></label>
      <label>Destino<select name="destination" defaultValue={filters.destination}>
        <option value="">Todos</option>{data.places.map(p=><option key={p.id} value={p.id}>{p.warehouse} · {p.name}</option>)}
      </select></label>
      <label>Estado<select name="status" defaultValue={filters.status}>
        <option value="">Todos</option><option value="DRAFT">Borrador</option><option value="CONFIRMED">Confirmado</option>
      </select></label>
      <ClearInventoryFilters href={root}/>
    </InventoryFilters>
    <div className="overflow-x-auto rounded-xl border border-border bg-surface">
      <table className="w-full text-left text-sm">
        <thead><tr>{["Documento","Fecha","Origen","Destino","Estado","Responsable","Acciones"].map(label=>
          <th key={label} className="p-3" scope="col">{label}</th>)}</tr></thead>
        <tbody>{data.rows.map(row=><tr key={row.id} className="border-t border-border">
          <td className="whitespace-nowrap p-3 font-semibold">{row.code}</td>
          <td className="whitespace-nowrap p-3">{colombianDateTime(row.date).date}</td>
          <td className="p-3">{row.warehouse}<p className="text-secondary">{row.location}</p></td>
          <td className="p-3">{row.targetWarehouse}<p className="text-secondary">{row.destination}</p></td>
          <td className="p-3">{row.status==="DRAFT"?"Borrador":"Confirmado"}</td>
          <td className="p-3">{row.responsible}</td>
          <td className="p-3"><Link className="inventory-action whitespace-nowrap hover:underline" href={root+"/"+row.id}>Consultar</Link></td>
        </tr>)}</tbody>
      </table>
      {!data.rows.length && <p className="p-4">Sin transferencias para los filtros seleccionados.</p>}
    </div>
    <ListPagination page={filters.page} more={data.more} total={data.rows[0]?.total??0} href={href}/>
  </>;
}
