"use client";

import { Help } from "@/components/help/Help";
import Link from "next/link";
import { countDate, countLabel, formatMoney } from "./presentation";
import { useEffect, useRef, useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { initialRequest, message } from "@/services/initial-inventory.service";
import type { InitialDetail, InitialProduct } from "@/server/services/initial-inventory.service";
import type { InitialCost, InitialRow } from "@/validators/initial-inventory.validation";
import { amount, serialNumber, initialCost } from "@/validators/inventory.validation";

const root = "/inventory/initial";
const field = "w-full min-w-0 rounded-lg border border-muted-foreground bg-surface px-3 py-2 text-sm disabled:bg-background";
const panel = "grid min-w-0 gap-3 rounded-xl border border-border bg-surface p-4";
type Price = {unitCost:string; quality:"DOCUMENTED"|"ESTIMATED"; source:string; reason:string; changed:boolean};
type Serial = {serialNumber:string;notes:string;price:Price};
type Row = InitialProduct & {quantity:string;serials:Serial[];price:Price};
const price = (cost?:InitialCost):Price=>({
  unitCost:cost && cost.quality!=="PENDING" ? cost.unitCost : "",
  quality:cost?.quality==="DOCUMENTED" ? "DOCUMENTED" : "ESTIMATED",source:cost?.source??"",
  reason:cost && cost.quality!=="PENDING" ? cost.reason??"" : "",changed:false,
});
const normalize = (v:string)=>v.trim().replace(",",".");
const zero = (q:string)=>/^0+([.,]0+)?$/.test(q);
function capture(p:Price) {
  if (!p.changed) return undefined;
  const unitCost = normalize(p.unitCost);
  const source = p.source.trim() || undefined;
  const value = initialCost.safeParse(unitCost ? {unitCost,source,quality:p.quality,reason:p.reason.trim()||undefined}
    : {quality:"PENDING",source});
  if (!value.success) throw new Error("Revisa el costo y sus decimales. Si es cero, indica la justificación.");
  return value.data;
}

function Cost({value,set,editable,currency,decimalPlaces}:{value:Price;set:(p:Price)=>void;editable:boolean;currency:string;decimalPlaces?:number}) {
  const patch=(v:Partial<Price>)=>set({...value,...v,changed:true});
  if (!editable) return <p className="text-sm">{value.unitCost ? formatMoney(value.unitCost,currency,decimalPlaces)+
    (value.quality==="DOCUMENTED"?" · Documentado":" · Estimado") : "Costo pendiente"} {value.source} {value.reason}</p>;
  return <div className="grid items-end gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
    <label>Costo unitario · {currency}<input inputMode="decimal" placeholder="Pendiente" className={field} value={value.unitCost} onChange={e=>patch({unitCost:e.target.value})}/></label>
    <label>Calidad<select className={field} disabled={!value.unitCost} value={value.unitCost ? value.quality : "PENDING"} onChange={e=>patch({quality:e.target.value==="DOCUMENTED"?"DOCUMENTED":"ESTIMATED"})}>
      <option value="PENDING" disabled>Pendiente</option><option value="ESTIMATED">Estimado</option><option value="DOCUMENTED">Documentado</option></select></label>
    <label>Origen<input className={field} value={value.source} onChange={e=>patch({source:e.target.value})}/></label>
    <label>Justificación{zero(value.unitCost)?" *":""}<input className={field} value={value.reason} onChange={e=>patch({reason:e.target.value})}/></label>
  </div>;
}

function Picker({add}:{add:(p:InitialProduct)=>void}) {
  const [search,setSearch] = useState("");
  const [page,setPage] = useState(1);
  const [items,setItems] = useState<InitialProduct[]>([]);
  const [more,setMore] = useState(false);
  const [error,setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if (!search.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(()=>{
      initialRequest({action:"products",search,page},controller.signal).then(result=>{
        if (controller.signal.aborted || result.action!=="products") return;
        setItems(result.items);setMore(result.more);setError(result.items.length ? "" : "Sin referencias disponibles.");
      }).catch(e=>{if (!controller.signal.aborted) setError(message(e));});
    },250);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[search,page]);
  function choose(product:InitialProduct) {
    add(product);setSearch("");setPage(1);setItems([]);setMore(false);setError("");input.current?.focus();
  }
  return <div className="relative grid gap-2">
    <label className="font-medium">Agregar producto
      <input className={field} ref={input} maxLength={254} type="search" placeholder="Código actual, anterior o nombre" value={search}
        onChange={e=>{setSearch(e.target.value);setPage(1);setItems([]);setMore(false);setError("");}}
        onKeyDown={e=>{if(e.key==="Enter" && search && items[0]) {e.preventDefault();choose(items[0]);}}}/></label>
    {error && <p role="status">{error}</p>}
    {search && <div className="max-h-56 overflow-auto rounded-lg border border-border">
      {items.map(item=><button key={item.productId} type="button" className="flex w-full items-center gap-2 p-2 text-left text-sm hover:bg-primary-soft focus:bg-primary-soft"
        onClick={()=>choose(item)}><Plus size={16}/><strong>{item.code}</strong>{item.name} · {item.symbol}{item.serialized?" · Serie":""}</button>)}
      {(page>1 || more) && <div className="flex gap-2 p-2"><Button size="sm" disabled={page===1} onClick={()=>{setItems([]);setPage(page-1);}}>Anterior</Button>
        <Button size="sm" disabled={!more} onClick={()=>{setItems([]);setMore(false);setPage(page+1);}}>Siguiente</Button></div>}
    </div>}
  </div>;
}

function serialize(row:Row,editCosts:boolean):InitialRow {
  const quantity = row.serials.length ? String(row.serials.length) : normalize(row.quantity);
  if (row.serialized && !row.serials.length && !zero(quantity)) {
    throw new Error(row.code+" · Registra las unidades serializadas o marca el conteo verificado en cero.");
  }
  if (!amount.safeParse(quantity).success || ((!row.fractions || row.serialized) && /\.\d*[1-9]/.test(quantity))) {
    throw new Error(row.code+" · Indica una cantidad "+(row.fractions && !row.serialized ? "de hasta seis decimales." : "entera."));
  }
  if (row.serialized && row.price.changed) throw new Error(row.code+" · Aplica el costo común antes de guardar.");
  const unique = new Set<string>();
  const serials = row.serials.map(s=>{
    const parsed = serialNumber.safeParse(s.serialNumber);
    if (!parsed.success || unique.has(parsed.data.toUpperCase())) throw new Error(row.code+" · Completa las series sin duplicados. Usa letras, números, puntos, guiones o guiones bajos.");
    unique.add(parsed.data.toUpperCase());
    return {serialNumber:parsed.data,notes:s.notes,cost:editCosts ? capture(s.price) : undefined};
  });
  if (editCosts && !row.serialized && zero(quantity) && row.price.unitCost) throw new Error(row.code+" · Revisa el costo antes de registrar una cantidad cero.");
  return {productId:row.productId,unitId:row.unitId,quantity,serials,cost:editCosts && !row.serialized ? capture(row.price) : undefined};
}

export function InitialEditor({data}:{data:InitialDetail}) {
  const doc = data.doc;
  const [warehouse,setWarehouse] = useState(doc?.warehouseId??"");
  const [location,setLocation] = useState(doc?.locationId??"");
  const [date,setDate] = useState(doc?.countedOn??"");
  const [notes,setNotes] = useState(doc?.notes??"");
  const [rows,setRows] = useState<Row[]>(()=>data.lines.map(l=>({...l,price:price(l.cost),
    serials:l.serials.map(s=>({...s,price:price(s.cost)}))})));
  const [dirty,setDirty] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [showValidation,setShowValidation] = useState(false);
  const [review,setReview] = useState(false);
  const lock = useRef(false);
  const section = useRef<HTMLElement>(null);
  const scrollToHeader = () => section.current?.scrollIntoView({block:"start"});
  const editing = data.edit && !review;
  const editCosts = editing && !!data.editCosts;
  const locations = data.places.filter(l=>l.warehouseId===warehouse);
  const warehouses = [...new Map(data.places.map(l=>[l.warehouseId,l])).values()];
  useEffect(()=>{
    if (!dirty) return;
    function leave(e:BeforeUnloadEvent){if(!lock.current) e.preventDefault();}
    window.addEventListener("beforeunload",leave);
    return ()=>window.removeEventListener("beforeunload",leave);
  },[dirty]);
  function update(i:number,patch:Partial<Row>){
    setDirty(true);setRows(rows.map((r,j)=>j===i ? {...r,...patch} : r));
  }
  function add(product:InitialProduct) {
    if(rows.some(r=>r.productId===product.productId)) {setError("La referencia ya está en el documento. Edita su cantidad.");return;}
    setDirty(true);setError("");setRows([...rows,{...product,quantity:"",serials:[],price:price()}]);
    requestAnimationFrame(()=>document.getElementById(product.productId)?.focus());
  }
  const validation: string[] = [];
  if (!location) validation.push("Selecciona la ubicación.");
  if (!date) validation.push("Registra la fecha de conteo.");
  if (!rows.length) validation.push("Agrega al menos un producto.");
  const lines = rows.flatMap(row => {
    try { return [serialize(row,editCosts)]; }
    catch (e) { validation.push(message(e)); return []; }
  });
  async function submit(action:"save"|"confirm"|"discard") {
    if (lock.current) return;
    if (action==="discard" && !window.confirm("¿Descartar este borrador? Se eliminará la captura sin modificar existencias.")) return;
    if (action==="save" && validation.length) {
      setShowValidation(true);scrollToHeader();return;
    }
    lock.current=true;setBusy(true);setError("");
    try {
      const result = await initialRequest(action==="save" ?
        {action,previous:doc ? {id:doc.id,version:doc.version}:undefined,locationId:location,countedOn:date,notes,
          lines} : {action,id:doc!.id,version:doc!.version});
      if(!("id" in result)) throw new Error("Consulta nuevamente el documento.");
      setDirty(false);
      window.location.replace(action==="discard" ? root : root+"/"+result.id);
    } catch(e) {
      lock.current=false;setBusy(false);setError(message(e));scrollToHeader();
    }
  }

  return <section ref={section} className="grid min-w-0 gap-4">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><Link href={root} onNavigate={e=>{if(dirty && !window.confirm("¿Salir sin guardar los cambios?")) e.preventDefault();}} className="text-sm font-medium text-primary underline">Inventario inicial</Link>
        <h1 className="text-2xl font-semibold">{review ? "Revisar " : ""}{doc?.code??"Nuevo documento"}</h1></div>
      <Help topic="inventory-opening"/>
      <span className="rounded-full bg-primary-soft px-3 py-1 text-sm font-semibold">{doc?.status==="CONFIRMED"?"Confirmado":dirty?"Cambios sin guardar":"Borrador"}</span>
    </header>
    {showValidation && validation.length>0 && <Alert variant="error" role="alert"><ul>{validation.map(issue=><li key={issue}>{issue}</li>)}</ul></Alert>}
    {error && <Alert variant="error" role="alert">{error} {doc && <Button variant="secondary" size="sm" onClick={()=>{
      if(!dirty || window.confirm("¿Volver a consultar y perder los cambios sin guardar?")) window.location.reload();
    }}>Volver a consultar</Button>}</Alert>}
    {review && <Alert>Al confirmar, las existencias se incorporarán de forma permanente. Revisa cada cantidad, ubicación y serie.</Alert>}
    {doc?.status==="CONFIRMED" && <Alert variant="success">Confirmado por {doc.confirmedBy} el {new Date(doc.confirmedAt!).toLocaleString("es-CO")}. Los nombres y códigos de catálogo son los vigentes. El conteo y las series corresponden al registro original. Las correcciones físicas se realizarán mediante ajustes.</Alert>}
    <fieldset disabled={busy} className="grid min-w-0 gap-4">
      <div className={panel+" text-sm sm:grid-cols-2 lg:grid-cols-4"}>
        {editing ? <>
          <label>Bodega<select className={field} value={warehouse} onChange={e=>{
            const id=e.target.value;const choices=data.places.filter(l=>l.warehouseId===id);
            setWarehouse(id);setLocation(choices.length===1?choices[0].id:"");setDirty(true);
          }}><option value="">Selecciona una bodega</option>{warehouses.map(l=><option key={l.warehouseId} value={l.warehouseId}>
            {l.warehouseCode} · {l.warehouse}{l.kind==="VIRTUAL"?" (virtual)":""}</option>)}</select></label>
          <label>Ubicación<select className={field} value={location} onChange={e=>{setLocation(e.target.value);setDirty(true);}}>
            <option value="">Selecciona ubicación</option>{locations.map(l=><option key={l.id} value={l.id}>{l.code} · {l.name}</option>)}</select></label>
          <label>Fecha de conteo<input type="date" className={field} value={date} onChange={e=>{setDate(e.target.value);setDirty(true);}}/></label>
        </> : <><p>Bodega<br/><strong>{doc?.warehouse}</strong></p><p>Ubicación<br/><strong>{doc?.location}</strong></p><p>Fecha de conteo<br/><strong>{countDate(date)}</strong></p></>}
        <p>Responsable<br/><strong>{doc?.responsible??data.actor}</strong></p>
        {editing ? <label className="sm:col-span-full">Observaciones (opcional)
          <input className={field} value={notes} onChange={e=>{setNotes(e.target.value);setDirty(true);}}/></label> :
          notes && <p className="sm:col-span-full">{notes}</p>}
        {editing && <p className="sm:col-span-full text-muted-foreground">La fecha identifica el conteo. Las existencias cambian al confirmar. Una bodega virtual registra inventario propio en custodia externa.</p>}
      </div>
      <div className={panel}>
        <div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold">{countLabel(rows.length,"producto","productos")}</h2>
          <span className="text-sm">{countLabel(rows.filter(r=>!r.serials.length && zero(r.quantity)).length,"referencia","referencias")} en cero · {countLabel(rows.reduce((n,r)=>n+r.serials.length,0),"serie","series")}</span></div>
        {editing && <><Picker add={add}/><p className="text-sm text-muted-foreground">Usa Intro para agregar el primer resultado. Registra 0 solo si verificaste que no hay existencias. Un campo vacío no equivale a cero.</p></>}
        {editCosts && data.currency && <p className="text-sm">Costos iniciales en {data.currency}. Deja el costo vacío si lo desconoces. Un costo de cero requiere justificación. <Help hint={["inventory-opening","Costo inicial"]}/></p>}
        {rows.map((row,i)=>{
          const serials = row.serials;
          const changeSerial=(j:number,patch:Partial<Serial>)=>update(i,{serials:serials.map((s,k)=>k===j?{...s,...patch}:s)});
          const append=()=>{
            update(i,{quantity:"",serials:[...serials,{serialNumber:"",notes:"",price:price()}]});
            requestAnimationFrame(()=>document.getElementById(row.productId+"-"+serials.length)?.focus());
          };
          return <article key={row.productId} className="grid min-w-0 gap-3 border-t border-border py-3 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1 basis-48 wrap-anywhere"><strong>{row.code} · {row.name}</strong>
                <p className="text-muted-foreground">{row.symbol} · {row.serialized?"Por número de serie":row.fractions?"Admite fracciones":"Solo enteros"}</p></div>
              {editing && !row.serialized ? <label className="w-40">Cantidad · {row.symbol}
                <input id={row.productId} inputMode="decimal" className={field} value={row.quantity} onChange={e=>update(i,{quantity:e.target.value})}/></label> :
                <strong>{serials.length || row.quantity || "Sin contar"} {row.symbol}</strong>}
              {editing && <Button variant="ghost" aria-label={"Quitar "+row.name} icon={Trash2} onClick={()=>{setDirty(true);setRows(rows.filter(r=>r!==row));}}/>}
            </div>
            {!row.serialized && data.currency && (!zero(row.quantity) || row.price.unitCost) &&
              <Cost value={row.price} set={p=>update(i,{price:p})} editable={editCosts} currency={data.currency} decimalPlaces={data.decimalPlaces}/>}
            {row.serialized && editing && <div className="flex flex-wrap items-center gap-3">
              <Button id={row.productId} icon={Plus} variant="secondary" size="sm" onClick={append}>Agregar serie</Button>
              {!serials.length && <label><input type="checkbox" checked={row.quantity==="0"} onChange={e=>update(i,{quantity:e.target.checked?"0":""})}/> Conteo verificado en cero</label>}
              {!serials.length && <Help hint={["inventory-opening","Cantidad cero"]}/> }
              <span>Una serie por unidad. Usa Intro para continuar.</span></div>}
            {editCosts && data.currency && serials.length>1 && <details className="rounded-lg bg-background p-3">
              <summary className="cursor-pointer font-medium">Aplicar costo común a las series</summary>
              <Cost currency={data.currency} decimalPlaces={data.decimalPlaces} value={row.price} editable set={p=>update(i,{price:p})}/>
              <Button className="mt-2" size="sm" disabled={!row.price.changed} onClick={()=>update(i,{price:price(),serials:serials.map(s=>({...s,price:{...row.price}}))})}>Aplicar a todas</Button>
              <p>Ajusta las excepciones en cada unidad antes de guardar.</p>
            </details>}
            {serials.map((s,j)=><div key={j} className="grid gap-2 rounded-lg bg-background p-3">
              {editing ? <div className="flex flex-wrap items-end gap-2">
                <label className="min-w-0 flex-1 basis-40">Serie {j+1}
                  <input className={field} id={row.productId+"-"+j} value={s.serialNumber} onChange={e=>changeSerial(j,{serialNumber:e.target.value})}
                    onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();append();}}}/></label>
                <label className="min-w-0 flex-1 basis-48">Observación individual
                  <input className={field} value={s.notes} onChange={e=>changeSerial(j,{notes:e.target.value})}/></label>
                <Button icon={Trash2} variant="ghost" aria-label={"Quitar serie "+(j+1)} onClick={()=>update(i,{serials:serials.filter((_,k)=>k!==j),quantity:""})}/>
              </div> : <p className="wrap-anywhere"><strong>{s.serialNumber}</strong> {s.notes}</p>}
              {data.currency && <Cost currency={data.currency} decimalPlaces={data.decimalPlaces} editable={editCosts} value={s.price} set={p=>changeSerial(j,{price:p})}/>}
            </div>)}
          </article>;
        })}
      </div>
      <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-border bg-surface p-3">
        {review ? <><Button variant="secondary" onClick={()=>setReview(false)}>Volver al documento</Button>
          <Button loading={busy} onClick={()=>submit("confirm")}>Confirmar inventario</Button></> : <>
          {editing && doc && <Button variant="danger" onClick={()=>submit("discard")}>Descartar borrador</Button>}
          {editing && <Button icon={Save} disabled={!dirty} loading={busy} onClick={()=>submit("save")}>Guardar borrador</Button>}
          {data.confirm && <Button variant="secondary" disabled={dirty} onClick={()=>{setReview(true);scrollToHeader();}}>Revisar y confirmar</Button>}
          {!editing && !data.confirm && <Link className="text-primary underline" href={root}>Volver al listado</Link>}
        </>}
      </div>
    </fieldset>
  </section>;
}
