"use client";

import { Help } from "@/components/help/Help";
import Link from "next/link";
import { countDate } from "./presentation";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import type { InitialResponse, InitialDetail } from "@/server/services/initial-inventory.service";
import { initialRequest, message } from "@/services/initial-inventory.service";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { InitialEditor } from "./InitialEditor";

const root = "/inventory/initial";
const style = "min-w-0 w-full rounded-lg border border-muted-foreground bg-surface px-3 py-2 text-sm";
type List = Extract<InitialResponse,{action:"list"}>;
const empty = {search:"",status:"",warehouseId:"",locationId:"",from:"",to:"",page:1};

export function InitialInventory({target}:{target?:string}) {
  const [query,setQuery] = useState(empty);
  const [search,setSearch] = useState("");
  const [data,setData] = useState<List|InitialDetail>();
  const [error,setError] = useState("");
  const [reload,setReload] = useState(0);
  useEffect(()=>{
    const timer = setTimeout(()=>setQuery(q=>q.search===search ? q : {...q,search,page:1}),300);
    return ()=>clearTimeout(timer);
  },[search]);
  useEffect(()=>{
    const controller = new AbortController();
    const {page,search,status,warehouseId,locationId,from,to} = query;
    initialRequest(target ? {action:"detail",id:target==="new" ? undefined : target} :
      {action:"list",page,search,status:status==="DRAFT" || status==="CONFIRMED" ? status : undefined,
        warehouseId:warehouseId||undefined,locationId:locationId||undefined,from:from||undefined,to:to||undefined},
      controller.signal).then(result=>{
        if (controller.signal.aborted) return;
        if (result.action==="list" || result.action==="detail") {setData(result);setError("");}
      }).catch(e=>{if (!controller.signal.aborted) {setData(undefined);setError(message(e));}});
    return ()=>controller.abort();
  },[query,target,reload]);
  function filter(change:Partial<typeof query>) {setQuery(q=>({...q,page:1,...change}));}
  if (data?.action==="detail") return <InitialEditor data={data}/>;
  const warehouses = [...new Map(data?.places.map(l=>[l.warehouseId,l])).values()];
  return <section className="grid min-w-0 gap-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-sm font-medium text-primary">Inventarios</p>
        <Link href="/inventory" className="text-sm underline">Existencias</Link>
        <h1 className="text-2xl font-semibold tracking-tight">Inventario inicial</h1></div>
      <div className="flex flex-wrap items-center gap-2"><Help topic="inventory-opening"/>
      {data?.canCreate && <Link href={root+"/new"} className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 font-medium text-surface hover:bg-primary-hover">
        <Plus size={18}/>Nuevo documento</Link>}</div>
    </header>
    {!target && <div className="grid gap-3 rounded-xl border border-border bg-surface p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <label className="grid gap-1 sm:col-span-2">Buscar documento
        <span className="relative"><Search className="absolute top-2.5 left-3 size-4"/>
          <input type="search" className={style+" pl-10"} placeholder="Código INI-…" maxLength={254} value={search} onChange={e=>setSearch(e.target.value)}/></span></label>
      <label>Estado<select className={style} value={query.status} onChange={e=>filter({status:e.target.value})}>
        <option value="">Todos</option><option value="DRAFT">Borrador</option><option value="CONFIRMED">Confirmado</option></select></label>
      <label>Bodega<select className={style} value={query.warehouseId} onChange={e=>filter({warehouseId:e.target.value,locationId:""})}>
        <option value="">Todas</option>{warehouses.map(l=><option key={l.warehouseId} value={l.warehouseId}>{l.warehouse}</option>)}</select></label>
      <label>Ubicación<select className={style} value={query.locationId} onChange={e=>filter({locationId:e.target.value})}>
        <option value="">Todas</option>{data?.places.filter(l=>!query.warehouseId || l.warehouseId===query.warehouseId).map(l=>
          <option key={l.id} value={l.id}>{l.warehouse} · {l.name}</option>)}</select></label>
      <label>Conteo desde<input className={style} type="date" value={query.from} onChange={e=>filter({from:e.target.value})}/></label>
      <label>Conteo hasta<input className={style} type="date" value={query.to} onChange={e=>filter({to:e.target.value})}/></label>
      <Button className="self-end" variant="secondary" onClick={()=>{setSearch("");setQuery(empty);}}>Limpiar filtros</Button>
    </div>}
    {error ? <Alert variant="error" role="alert">{error} <Button variant="secondary" onClick={()=>setReload(x=>x+1)}>Volver a consultar</Button></Alert> :
      !data ? <p role="status">Consultando documentos…</p> : <>
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="bg-primary-soft"><tr>{["Documento","Conteo","Bodega y ubicación","Responsable","Estado","Confirmación","Acción"].map(h=>
            <th key={h} className="p-3 font-semibold">{h}</th>)}</tr></thead>
          <tbody>{data.items.map(row=><tr key={row.id} className="border-t border-border">
            <td className="whitespace-nowrap p-3 font-semibold">{row.code}</td><td className="p-3">{countDate(row.countedOn)}</td>
            <td className="p-3">{row.warehouse}<div className="text-xs text-muted-foreground">{row.location}</div></td>
            <td className="p-3">{row.responsible}</td>
            <td className="p-3"><span className={row.status==="DRAFT" ? "rounded-full bg-warning-soft px-2 py-1 text-warning" : "rounded-full bg-success-soft px-2 py-1 text-success"}>
              {row.status==="DRAFT"?"Borrador":"Confirmado"}</span></td>
            <td className="p-3">{row.confirmedAt ? new Date(row.confirmedAt).toLocaleString("es-CO") : "—"}</td>
            <td className="p-3"><Link className="font-semibold text-primary underline" href={root+"/"+row.id}>{row.status==="DRAFT" && data.canCreate ? "Retomar" : "Consultar"}</Link></td>
          </tr>)}</tbody>
        </table>
        {!data.items.length && <p className="p-6 text-center">No hay documentos que coincidan con la consulta.</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><span>{data.total} documentos</span>
        <div className="flex items-center gap-2"><Button size="sm" variant="secondary" icon={ChevronLeft} aria-label="Anterior" disabled={data.page===1} onClick={()=>filter({page:data.page-1})}/>
          {data.page} de {data.pages}
          <Button size="sm" variant="secondary" icon={ChevronRight} aria-label="Siguiente" disabled={data.page===data.pages} onClick={()=>filter({page:data.page+1})}/></div>
      </div></>}
  </section>;
}
