"use client";

import { Help } from "@/components/help/Help";
import Link from "next/link";
import { useEffect,useState } from "react";
import { formatMoney, formatQuantity } from "@/components/inventory/presentation";
import type { readValuation } from "@/server/services/inventory-valuation-query.service";
import { LocationStock } from "@/components/inventory/LocationStock";
import { Alert } from "@/components/ui/Alert";
import type { readStock } from "@/server/services/stock-query.service";

type Stock = Awaited<ReturnType<typeof readStock>>;

export function ProductStock({product,serialized,economic}:{product:string;serialized:boolean;economic:boolean}) {
  const [data,setData] = useState<Stock>();
  const [error,setError] = useState(false);
  useEffect(()=>{
    const controller = new AbortController();
    fetch("/api/inventory/stock",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({product}),signal:controller.signal,
    }).then(async response=>{
      if (!response.ok) throw new Error();
      const payload = await response.json();
      setData(payload.data);
    }).catch(()=>{if (!controller.signal.aborted) setError(true);});
    return ()=>controller.abort();
  },[product]);
  const row = data?.rows[0];
  if (error) return <Alert variant="error">No se pudieron consultar las existencias. Revisa tus permisos y vuelve a abrir la pestaña.</Alert>;
  if (!data) return <p role="status">Consultando existencias…</p>;
  if (!row) return <p>La referencia no está disponible para consulta de inventario.</p>;
  return <section className="grid gap-3 rounded-xl border border-border bg-surface p-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Existencias</h2>
      <Help hint={["inventory-stock","Pestaña Inventario"]}/></div>
    <dl className="grid gap-3 sm:grid-cols-3">{[["Internas",row.internal],["Externas",row.external],["Total",row.total]].map(([label,value])=>
      <div className="rounded-lg bg-background p-3" key={label}><dt className="text-secondary">{label}</dt><dd className="text-lg font-semibold tabular-nums">{formatQuantity(value)} {row.unit}</dd></div>)}</dl>
    {row.below && <p className="font-medium text-warning">Bajo mínimo</p>}
    <p>Mínimo configurado · {row.minimum===null?"Sin definir":formatQuantity(row.minimum)+" "+row.unit}</p>
    <LocationStock locations={data.locations} unit={row.unit}/>
    {economic && <ProductValuation product={product}/>}
    <div className="flex flex-wrap gap-4">
      <Link className="font-medium text-primary hover:underline" href={{pathname:"/inventory/history",query:{product}}}>Consultar Kardex</Link>
      {serialized && <Link className="font-medium text-primary hover:underline" href={{pathname:"/inventory/series",query:{product}}}>Consultar números de serie</Link>}
    </div>
  </section>;
}

function ProductValuation({product}:{product:string}) {
  const [result,setResult] = useState<Awaited<ReturnType<typeof readValuation>>>();
  useEffect(()=>{
    const controller = new AbortController();
    fetch("/api/inventory/stock",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({product,economic:true}),signal:controller.signal,
    }).then(async response=>{
      if (response.ok) setResult((await response.json()).data);
    }).catch(()=>{});
    return ()=>controller.abort();
  },[product]);
  if (!result) return null;
  const first = result.rows[0];
  return <div className="rounded-lg border border-border p-3">
    <h3 className="font-semibold">Valoración</h3>
    <p>Importe conocido · {first?.totalKnown!=null?formatMoney(first.totalKnown,first.currency,first.decimals):"Sin importe determinable"}</p>
    {first && <p>{first.pendingReferences>0?"Valoración incompleta · hay cantidades pendientes.":"Valoración completa."}</p>}
    <Link className="font-medium text-primary hover:underline" href={{pathname:"/inventory/valuation",query:{product}}}>Consultar valoración</Link>
  </div>;
}
