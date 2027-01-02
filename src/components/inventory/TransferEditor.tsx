"use client";

import { Help } from "@/components/help/Help";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { inventoryRequest, message } from "@/services/initial-inventory.service";
import type { TransferCommand } from "@/validators/transfer.validation";
import { amount } from "@/validators/inventory.validation";
import type { TransferDetail, TransferProduct, TransferResponse, newTransfer } from "@/server/services/transfer.service";
import { colombianDateTime, formatQuantity } from "./presentation";
import { ListHeading, ProductIdentity } from "./InventoryList";

const root = "/inventory/transfers";
const field = "w-full rounded-lg border border-muted-foreground bg-surface px-3 py-2";
const panel = "grid gap-4 rounded-xl border border-border bg-surface p-5";
type Place = Awaited<ReturnType<typeof newTransfer>>[number];
type Unit = {unitId:string;number:string};
type Row = {product:TransferProduct;quantity:string;units:Unit[]};
type Save = Extract<TransferCommand,{action:"save"}>;

function request(command:TransferCommand,signal?:AbortSignal) {
  return inventoryRequest<TransferResponse>("/api/inventory/transfers",command,signal);
}
function numeric(value:string) {
  const [whole,fraction=""] = value.split(".");
  return BigInt(whole+fraction.padEnd(6,"0"));
}
function toLine(row:Row):Save["draft"]["lines"][number] {
  const product = row.product;
  const quantity = product.serialized ? String(row.units.length) : row.quantity.trim().replace(",",".");
  if (!amount.safeParse(quantity).success || numeric(quantity)<=BigInt(0)) {
    throw new Error(product.code+(product.serialized?" · Selecciona las unidades del origen.":" · Ingresa una cantidad positiva."));
  }
  if (!product.fractions && /\.\d*[1-9]/.test(quantity)) {
    throw new Error(product.code+" · La cantidad debe ser entera.");
  }
  return {productId:product.productId,unitId:product.unitId,quantity,units:row.units.map(({unitId})=>({unitId}))};
}
function label(place:Place) {
  return place.warehouse+" · "+place.name+(place.kind==="VIRTUAL"?" (virtual)":"");
}

export function TransferEditor({detail,places}:{detail?:TransferDetail;places:Place[]}) {
  const router = useRouter();
  const doc = detail?.doc;
  const [origin,setOrigin] = useState(doc?.locationId??"");
  const [destination,setDestination] = useState(doc?.destinationId??"");
  const [notes,setNotes] = useState(doc?.notes??"");
  const [rows,setRows] = useState<Row[]>(()=>detail?.rows.map(row=>({
    product:{...row.reference,available:[]},quantity:row.quantity,units:row.selected,
  }))??[]);
  const [search,setSearch] = useState("");
  const [results,setResults] = useState<TransferProduct[]>([]);
  const [searching,setSearching] = useState(false);
  const [dirty,setDirty] = useState(false);
  const [review,setReview] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const locked = useRef(false);
  const editing = (!detail || detail.edit) && !review;

  useEffect(()=>{
    if (!editing || !origin || !search.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(()=>{
      request({action:"products",locationId:origin,search},controller.signal).then(data=>{
        if (data.action==="products" && !controller.signal.aborted) {
          setResults(data.items);setSearching(false);
        }
      }).catch(error=>{if (!controller.signal.aborted) {setError(message(error));setSearching(false);}});
    },250);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[editing,origin,search]);

  useEffect(()=>{
    if (!dirty) return;
    const warn = (event:BeforeUnloadEvent)=>event.preventDefault();
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty]);

  function update(productId:string,patch:Partial<Row>) {
    setDirty(true);
    setRows(current=>current.map(row=>row.product.productId===productId?{...row,...patch}:row));
  }
  function add(product:TransferProduct) {
    setRows(current=>current.some(row=>row.product.productId===product.productId)?current:[...current,{product,quantity:"",units:[]}]);
    setSearch("");setResults([]);setSearching(false);setDirty(true);
  }
  async function refresh(productId:string) {
    setError("");
    try {
      const data = await request({action:"products",locationId:origin,search:"",productId});
      if (data.action!=="products" || !data.items[0]) throw new Error("El producto ya no está disponible.");
      const product=data.items[0];
      setRows(current=>current.map(row=>row.product.productId===productId?{...row,product}:row));
    } catch(error) {setError(message(error));}
  }
  async function submit(action:"save"|"confirm"|"discard") {
    if (locked.current) return;
    if (action==="discard" && !window.confirm("¿Descartar el borrador de transferencia?")) return;
    locked.current=true;setBusy(true);setError("");
    try {
      let command:TransferCommand;
      if (action==="save") {
        if (!origin || !destination || origin===destination) throw new Error("Selecciona ubicaciones distintas de origen y destino.");
        if (!rows.length) throw new Error("Agrega al menos un producto.");
        command={action,previous:doc?{id:doc.id,version:doc.version}:undefined,
          draft:{locationId:origin,destinationId:destination,notes,lines:rows.map(toLine)}};
      } else {
        if (!doc) throw new Error("Guarda primero el documento.");
        command={action,id:doc.id,version:doc.version};
      }
      const result=await request(command);
      if (!("id" in result)) throw new Error("No se pudo identificar el documento actualizado.");
      setDirty(false);setReview(false);
      if (action==="discard") router.replace(root);
      else if (result.id!==doc?.id) router.replace(root+"/"+result.id);
      else router.refresh();
    } catch(error) {setError(message(error));}
    finally {locked.current=false;setBusy(false);}
  }

  return <>
    <Link href={root} className="font-medium text-primary hover:underline" onNavigate={event=>{
      if (dirty && !window.confirm("¿Salir sin guardar los cambios?")) event.preventDefault();
    }}>Transferencias</Link>
    <ListHeading title={review?"Revisar "+doc?.code:doc?.code??"Nueva transferencia"}><Help topic="inventory-transfers"/></ListHeading>
    {detail && <p>{doc?.status==="CONFIRMED"?"Confirmada · Solo lectura":"Borrador"} · Responsable {detail.responsible}
      {doc?.confirmedAt && " · "+colombianDateTime(String(doc.confirmedAt)).date}</p>}
    {error && <Alert variant="error" role="alert">{error}</Alert>}
    {review && <Alert>La confirmación retira e incorpora estas cantidades en una sola operación. Se volverá a comprobar la disponibilidad en el origen.</Alert>}
    <fieldset disabled={busy} className="grid min-w-0 gap-4">
      {editing ? <div className={panel+" sm:grid-cols-2"}>
        <label>Origen<select className={field} value={origin} disabled={rows.length>0} onChange={event=>{
          const next=event.target.value;
          setOrigin(next);if(next===destination)setDestination("");setSearch("");setResults([]);setSearching(false);setDirty(true);
        }}><option value="">Selecciona ubicación de origen</option>
          {places.map(place=><option key={place.id} value={place.id}>{label(place)}</option>)}</select></label>
        <label>Destino<select className={field} value={destination} onChange={event=>{setDestination(event.target.value);setDirty(true);}}>
          <option value="">Selecciona ubicación de destino</option>{places.filter(place=>place.id!==origin)
            .map(place=><option key={place.id} value={place.id}>{label(place)}</option>)}</select></label>
        <label className="sm:col-span-2">Observaciones
          <textarea className={field} rows={2} maxLength={4000} value={notes} onChange={event=>{setNotes(event.target.value);setDirty(true);}}/>
        </label>
        {rows.length>0 && <p className="text-sm text-secondary sm:col-span-2">Quita los productos para cambiar el origen de la transferencia. <Help hint={["inventory-transfers","Origen y destino"]}/></p>}
      </div> : detail && <div className={panel+" sm:grid-cols-2"}>
        <div><h2 className="font-semibold">Origen</h2><p>{label(detail.origin)}</p></div>
        <div><h2 className="font-semibold">Destino</h2><p>{label(detail.destination)}</p></div>
        {notes && <p className="whitespace-pre-wrap sm:col-span-2">{notes}</p>}
      </div>}
      {editing && <div className={panel}>
        <label>Agregar producto<Input disabled={!origin} value={search} placeholder="Nombre, código actual o anterior"
          onChange={event=>{setSearch(event.target.value);setResults([]);setSearching(!!event.target.value.trim());}}
          onKeyDown={event=>{if(event.key==="Enter"&&results[0]){event.preventDefault();add(results[0]);}}}/></label>
        {search.trim() && (searching ? <p role="status">Buscando productos…</p> : results.length ? <ul>{results.map(product=><li key={product.productId}>
          <button type="button" className="w-full rounded-lg p-2 text-left hover:bg-primary-soft" onClick={()=>add(product)}>
            {product.code} · {product.name} · Disponible {formatQuantity(product.balance)} {product.symbol}
          </button>
        </li>)}</ul> : <p>Sin productos para la búsqueda.</p>)}
      </div>}
      {rows.map(row=>{
        const p=row.product;
        const options=p.available.filter(unit=>!row.units.some(selected=>selected.unitId===unit.unitId));
        const qty=p.serialized?String(row.units.length):row.quantity.trim().replace(",",".");
        const exceeds=amount.safeParse(qty).success && numeric(qty)>numeric(p.balance);
        return <section key={p.productId} className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3"><ProductIdentity code={p.code} name={p.name}/>
            {editing && <Button variant="secondary" onClick={()=>{setRows(rows.filter(item=>item!==row));setDirty(true);}}>Quitar producto</Button>}
          </div>
          {doc?.status!=="CONFIRMED" && <p>Disponible en origen · {formatQuantity(p.balance)} {p.symbol}</p>}
          {editing && exceeds && <p className="font-medium text-warning">La cantidad supera el saldo consultado en origen.</p>}
          {editing && p.serialized ? <>
            <div><Button variant="secondary" onClick={()=>refresh(p.productId)}>Consultar unidades vigentes</Button></div>
            {!!options.length && <label>Agregar unidad<select className={field} value="" onChange={event=>{
              const selected=options.find(unit=>unit.unitId===event.target.value);
              if(selected) update(p.productId,{units:[...row.units,selected]});
            }}><option value="">Selecciona una serie</option>{options.map(unit=><option key={unit.unitId} value={unit.unitId}>{unit.number}</option>)}</select></label>}
          </> : null}
          {editing && !p.serialized ? <label>Cantidad a transferir · {p.symbol}
            <Input value={row.quantity} inputMode="decimal" onChange={event=>update(p.productId,{quantity:event.target.value})}/>
          </label> : <p>Cantidad a transferir · {formatQuantity(qty)} {p.symbol}</p>}
          {!!row.units.length && <ul className="divide-y divide-border">{row.units.map(unit=><li key={unit.unitId} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>{unit.number}</span>
            {editing && <Button variant="secondary" onClick={()=>update(p.productId,{units:row.units.filter(item=>item.unitId!==unit.unitId)})}>Quitar serie</Button>}
          </li>)}</ul>}
        </section>;
      })}
    </fieldset>
    <div className="flex flex-wrap gap-3">
      {editing && <Button onClick={()=>submit("save")} loading={busy}>Guardar borrador</Button>}
      {detail?.edit && !review && <Button variant="secondary" disabled={busy} onClick={()=>submit("discard")}>Descartar borrador</Button>}
      {detail?.confirm && !review && <Button variant="secondary" disabled={dirty||busy} onClick={()=>setReview(true)}>Revisar confirmación</Button>}
      {review && <><Button variant="secondary" disabled={busy} onClick={()=>setReview(false)}>Volver</Button>
        <Button onClick={()=>submit("confirm")} loading={busy}>Confirmar transferencia</Button></>}
    </div>
  </>;
}
