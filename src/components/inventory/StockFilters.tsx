"use client";

import { ClearInventoryFilters, InventorySearch } from "./InventoryList";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import type { readStock, stockQuery } from "@/server/services/stock-query.service";
import type { z } from "zod";

type Query = z.infer<typeof stockQuery>;
type Places = Awaited<ReturnType<typeof readStock>>["places"];

export function StockFilters({query, places, categories}:{query:Query;places:Places;categories:{id:string;name:string}[]}) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  const warehouses = [...new Map(places.map(place => [place.warehouseId, place.warehouse])).entries()];
  const locations = places.filter(place => !query.warehouse || place.warehouseId === query.warehouse);

  function apply(form:HTMLFormElement, field?:string) {
    clearTimeout(timer.current);
    const next = new URLSearchParams();
    for (const [name,value] of new FormData(form)) {
      if (typeof value === "string" && value.trim() && !(field==="warehouse" && name==="location")) next.set(name,value.trim());
    }
    const show = ()=>router.replace("/inventory?"+next.toString(),{scroll:false});
    if (field==="search") timer.current = setTimeout(show,250);
    else show();
  }
  return <form onSubmit={event=>{event.preventDefault();apply(event.currentTarget);}} onChange={event=>{
    const target:EventTarget = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement) apply(event.currentTarget,target.name);
  }} className="inventory-filters grid items-end gap-4 rounded-xl border border-border bg-surface p-5 sm:grid-cols-2 xl:grid-cols-3">
        {query.product && <input type="hidden" name="product" value={query.product}/>}
        <InventorySearch label="Buscar" value={query.search}/>
        <label>Categoría <select name="category" defaultValue={query.category} className="rounded border p-2">
          <option value="">Todas</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
        <label>Bodega <select name="warehouse" defaultValue={query.warehouse} className="rounded border p-2">
          <option value="">Todas</option>{warehouses.map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select></label>
        <label>Ubicación <select name="location" defaultValue={query.location} className="rounded border p-2">
          <option value="">Todas</option>{locations.map(p=><option key={p.id} value={p.id}>{p.warehouse} · {p.name}</option>)}
        </select></label>
        <label>Estado <select name="state" defaultValue={query.state} className="rounded border p-2">
          <option value="">Todos</option><option value="positive">Con existencias</option>
          <option value="zero">Sin existencias</option><option value="pending">Pendiente de conteo</option>
        </select></label>
        <div onClick={event=>{
          clearTimeout(timer.current);
          const search = event.currentTarget.closest("form")?.elements.namedItem("search");
          if (search instanceof HTMLInputElement) search.value="";
        }}><ClearInventoryFilters href="/inventory"/></div>
      </form>;
}
