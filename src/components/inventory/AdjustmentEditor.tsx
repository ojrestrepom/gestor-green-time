"use client";

import { Help } from "@/components/help/Help";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { inventoryRequest, message } from "@/services/initial-inventory.service";
import type { AdjustmentCommand } from "@/validators/adjustment.validation";
import { amount, serialNumber } from "@/validators/inventory.validation";
import type { Draft, EconomicCommand } from "@/validators/inventory.validation";
import type { AdjustmentDetail, AdjustmentProduct, AdjustmentResponse, newAdjustment } from "@/server/services/adjustment.service";
import { colombianDateTime, countDate, formatQuantity } from "./presentation";
import { ListHeading, ProductIdentity } from "./InventoryList";

const root = "/inventory/adjustments";
const field = "w-full rounded-lg border border-muted-foreground bg-surface px-3 py-2";
const section = "grid gap-4 rounded-xl border border-border bg-surface p-5";
type Direction = "ADJUSTMENT_IN"|"ADJUSTMENT_OUT";
type Cost = NonNullable<Extract<EconomicCommand,{action:"capture"}>["common"]>;
type Row = {
  product:AdjustmentProduct; quantity:string; counted:string; reviewed:{quantity:string;version:number};
  units:{unitId?:string; number:string; costMode?:"common"|"reuse"|"pending"|"estimated"|"documented"; price?:string; reason?:string}[];
  costMode:"automatic"|"pending"|"estimated"|"documented"; price:string; reason:string; source:string;
};
type Configuration = Awaited<ReturnType<typeof newAdjustment>>;
function request(command:AdjustmentCommand,signal?:AbortSignal) {
  return inventoryRequest<AdjustmentResponse>("/api/inventory/adjustments",command,signal);
}
const normalize = (n:string)=>n.trim().replace(",",".");
const quantityPattern = /^\d{1,30}(\.\d{1,6})?$/;
function scaled(value:string) {
  const [whole,fraction=""] = value.split(".");
  return BigInt(whole+fraction.padEnd(6,"0"));
}
function quantityText(value:bigint) {
  const negative = value<BigInt(0);
  const digits = (negative?-value:value).toString().padStart(7,"0");
  const fraction = digits.slice(-6).replace(/0+$/,"");
  return (negative?"-":"")+digits.slice(0,-6)+(fraction?"."+fraction:"");
}
function fromProduct(product:AdjustmentProduct):Row {
  return {product,quantity:"",counted:"",reviewed:{quantity:product.balance,version:product.balanceVersion},
    units:[],costMode:"automatic",price:"",reason:"",source:""};
}

function draftLine(row:Row,count:boolean,direction:Direction):Draft["lines"][number]|null {
  const product = row.product;
  const units = row.units.map(unit=>{
    if (unit.unitId) return {unitId:unit.unitId};
    const parsed = serialNumber.safeParse(unit.number);
    if (!parsed.success) throw new Error(product.code+" · Registra un número de serie válido.");
    return {serialNumber:parsed.data};
  });
  const base = {productId:product.productId,unitId:product.unitId,units};
  if (count) {
    const counted = normalize(row.counted);
    if (!quantityPattern.test(counted) || (!product.fractions || product.serialized) && scaled(counted)%BigInt(1000000)!==BigInt(0)) {
      throw new Error(product.code+" · Registra una cantidad contada válida.");
    }
    const delta = scaled(counted)-scaled(row.reviewed.quantity);
    if (!delta) {
      if (units.length) throw new Error(product.code+" · Un conteo sin diferencia no admite entradas ni salidas de unidades.");
      return null;
    }
    if ((delta>BigInt(0))!==(direction==="ADJUSTMENT_IN")) {
      throw new Error(product.code+" · La diferencia tiene el sentido contrario. Regístrala en un ajuste separado.");
    }
    if (product.serialized && (delta<BigInt(0)?-delta:delta)!==BigInt(units.length)*BigInt(1000000)) {
      throw new Error(product.code+" · Identifica exactamente las unidades que entran o salen.");
    }
    return {...base,count:{counted,reviewedBalance:row.reviewed.quantity,reviewedVersion:row.reviewed.version}};
  }
  const value = product.serialized ? String(units.length) : normalize(row.quantity);
  if (!amount.safeParse(value).success || scaled(value)<=BigInt(0) || (!product.fractions && scaled(value)%BigInt(1000000)!==BigInt(0))) {
    throw new Error(product.code+" · Registra una cantidad positiva en la unidad base.");
  }
  return {...base,quantity:value};
}

function rowCost(row:Row) {
  let common:Cost|undefined;
  if (row.costMode==="pending") common={quality:"PENDING",source:row.source.trim()||undefined};
  if (row.costMode==="estimated" || row.costMode==="documented") {
    const unitCost = normalize(row.price);
    if (!amount.safeParse(unitCost).success) throw new Error(row.product.code+" · Registra un costo unitario válido.");
    common={quality:row.costMode==="estimated"?"ESTIMATED":"DOCUMENTED",unitCost,
      reason:row.reason.trim()||undefined,source:row.source.trim()||undefined};
  }
  const units = row.units.flatMap((unit,position)=>{
    let cost:Cost;
    if (!unit.costMode || unit.costMode==="common") return [];
    if (unit.costMode==="reuse") {
      if (!unit.reason?.trim()) throw new Error(row.product.code+" · Justifica la reincorporación de "+unit.number+".");
      cost={reuse:true,reason:unit.reason.trim()};
    } else if (unit.costMode==="pending") cost={quality:"PENDING"};
    else {
      const unitCost = normalize(unit.price??"");
      if (!amount.safeParse(unitCost).success) throw new Error(row.product.code+" · Revisa el costo de "+unit.number+".");
      cost={quality:unit.costMode==="estimated"?"ESTIMATED":"DOCUMENTED",unitCost,reason:unit.reason?.trim()||undefined};
    }
    return [{position,cost}];
  });
  return common || units.length ? {productId:row.product.productId,common,units}:undefined;
}

export function AdjustmentEditor({detail,configuration}:{detail?:AdjustmentDetail;configuration:Configuration}) {
  const router = useRouter();
  const doc = detail?.doc;
  const [location,setLocation] = useState(doc?.locationId??"");
  const [direction,setDirection] = useState<Direction>(doc?.type==="ADJUSTMENT_OUT"?"ADJUSTMENT_OUT":"ADJUSTMENT_IN");
  const [mode,setMode] = useState<"direct"|"count">(detail?.rows.some(r=>r.counted!==null)?"count":"direct");
  const [date,setDate] = useState(doc?.countedOn??"");
  const [reason,setReason] = useState(doc?.reason??"");
  const [corrects,setCorrects] = useState(detail?.correctsCode??"");
  const [notes,setNotes] = useState(doc?.notes??"");
  const [rows,setRows] = useState<Row[]>(()=>detail?.rows.map(row=>({
    ...fromProduct({...row.reference,available:[]}),quantity:row.quantity,counted:row.counted??"",
    reviewed:{quantity:row.reviewedBalance??row.reference.balance,version:row.reviewedVersion??row.reference.balanceVersion},
    units:row.selected.map(unit=>({unitId:unit.unitId??undefined,number:unit.serialNumber})),
  }))??[]);
  const [search,setSearch] = useState("");
  const [results,setResults] = useState<AdjustmentProduct[]>([]);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const writing = useRef(false);
  const [dirty,setDirty] = useState(false);
  const [review,setReview] = useState(false);
  const editable = !detail || detail.edit;
  const editing = editable && !review;
  const economic = configuration.economic && direction==="ADJUSTMENT_IN";

  useEffect(()=>{
    if (!editing || !location || !search.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(()=>{
      request({action:"products",locationId:location,search},controller.signal).then(data=>{
        if (data.action==="products" && !controller.signal.aborted) setResults(data.items);
      }).catch(error=>{if (!controller.signal.aborted) setError(message(error));});
    },250);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[editing,location,search]);

  useEffect(()=>{
    if (!dirty) return;
    const warn = (event:BeforeUnloadEvent)=>event.preventDefault();
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty]);

  function update(index:number,patch:Partial<Row>) {
    setDirty(true);
    setRows(previous=>previous.map((row,i)=>i===index?{...row,...patch}:row));
  }
  function add(product:AdjustmentProduct) {
    if (rows.some(row=>row.product.productId===product.productId)) return;
    setRows([...rows,fromProduct(product)]);setDirty(true);setSearch("");setResults([]);
  }
  async function refresh(index:number) {
    setError("");
    try {
      const row = rows[index];
      const data = await request({action:"products",locationId:location,search:"",productId:row.product.productId});
      if (data.action!=="products" || !data.items[0]) throw new Error("La referencia no está disponible.");
      const product = data.items[0];
      update(index,{product,reviewed:{quantity:product.balance,version:product.balanceVersion}});
    } catch(error) { setError(message(error)); }
  }

  async function submit(action:"save"|"confirm"|"discard") {
    if (writing.current) return;
    if (action==="discard" && !window.confirm("¿Descartar este borrador de ajuste?")) return;
    writing.current=true;setBusy(true);setError("");
    try {
      let command:AdjustmentCommand;
      if (action==="save") {
        if (!location || !reason.trim() || (mode==="count" && !date)) throw new Error("Indica ubicación, motivo y fecha del conteo cuando aplique.");
        const lines = rows.flatMap(row=>draftLine(row,mode==="count",direction)??[]);
        if (!lines.length) throw new Error("El ajuste requiere al menos una diferencia o cantidad positiva. Un conteo sin diferencia no genera ajuste.");
        const prices = economic ? rows.filter(row=>lines.some(line=>line.productId===row.product.productId)).flatMap(row=>rowCost(row)??[]) : [];
        command = {action,previous:doc ? {id:doc.id,version:doc.version}:undefined,
          correctsCode:corrects.trim()||undefined,
          draft:{type:direction,locationId:location,reason,notes:notes.trim()||null,
            countedOn:mode==="count"?date:null,lines},costs:prices};
      } else {
        if (!doc) throw new Error("Guarda primero el documento.");
        command={action,id:doc.id,version:doc.version};
      }
      const result = await request(command);
      if (!("id" in result)) throw new Error("No se pudo identificar el documento actualizado.");
      setDirty(false);setReview(false);
      if (result.id===doc?.id && action!=="discard") router.refresh();
      else router.replace(action==="discard"?root:root+"/"+result.id);
    } catch(error) { setError(message(error)); }
    finally {writing.current=false;setBusy(false);}
  }

  return <>
    <Link href={root} className="font-medium text-primary hover:underline" onNavigate={event=>{
      if (dirty && !window.confirm("¿Salir sin guardar los cambios?")) event.preventDefault();
    }}>Ajustes de inventario</Link>
    <ListHeading title={review?"Revisar "+doc?.code:doc?.code??"Nuevo ajuste"}><Help topic="inventory-adjustments"/></ListHeading>
    {doc && <p>{doc.status==="CONFIRMED"?"Confirmado · Solo lectura":"Borrador"} · Responsable {detail?.responsible}
      {doc.confirmedAt && " · "+colombianDateTime(String(doc.confirmedAt)).date}</p>}
    {error && <Alert variant="error" role="alert">{error}</Alert>}
    {review && <Alert>Al confirmar se aplicará este ajuste a las existencias. Los conteos se rechazan si cambió el saldo revisado.</Alert>}
    <fieldset disabled={busy} className="grid min-w-0 gap-4">
      {editing ? <div className={section+" sm:grid-cols-2"}>
        <label>Ubicación<select className={field} value={location} disabled={rows.length>0} onChange={event=>{
          setLocation(event.target.value);setResults([]);setDirty(true);
        }}><option value="">Selecciona ubicación</option>{configuration.places.map(place=>
          <option key={place.id} value={place.id}>{place.warehouse} · {place.name}</option>)}</select></label>
        <label>Sentido<select className={field} value={direction} disabled={!!doc || rows.length>0}
          onChange={event=>{setDirection(event.target.value as Direction);setDirty(true);}}>
          <option value="ADJUSTMENT_IN">Entrada</option><option value="ADJUSTMENT_OUT">Salida</option>
        </select></label>
        <label>Modalidad<select className={field} value={mode} onChange={event=>{setMode(event.target.value as typeof mode);setDirty(true);}}>
          <option value="direct">Cantidad de ajuste</option><option value="count">Conteo físico</option>
        </select></label>
        {mode==="count" && <label>Fecha del conteo<Input type="date" value={date} onChange={event=>{setDate(event.target.value);setDirty(true);}}/></label>}
        <label>Motivo obligatorio<Input value={reason} onChange={event=>{setReason(event.target.value);setDirty(true);}}/></label>
        <label>Observaciones<Input value={notes} onChange={event=>{setNotes(event.target.value);setDirty(true);}}/></label>
        <label>Consecutivo del documento confirmado a compensar<Input value={corrects}
          onChange={event=>{setCorrects(event.target.value);setDirty(true);}}/></label>
        <p className="text-sm text-secondary">Usa un documento por sentido. Las diferencias cero no generan movimientos. Quita las referencias para cambiar la ubicación. <Help hint={["inventory-adjustments","Conteo físico"]}/></p>
      </div> : <div className={section}>
        <p>{detail?.place.warehouse} · {detail?.place.name} · {direction==="ADJUSTMENT_IN"?"Entrada":"Salida"}</p>
        {date && <p>Conteo del {countDate(date)}</p>}
        <p>Motivo · {reason}</p>{notes && <p>{notes}</p>}
        {corrects && <p>Documento compensado · {corrects}</p>}
      </div>}
      {editing && <div className={section}>
        <label>Agregar producto<Input disabled={!location} value={search} placeholder="Nombre, código actual o anterior"
          onChange={event=>{setSearch(event.target.value);setResults([]);}}
          onKeyDown={event=>{if(event.key==="Enter"&&results[0]){event.preventDefault();add(results[0]);}}}/></label>
        {search && <ul>{results.map(product=><li key={product.productId}>
          <button type="button" className="w-full rounded-lg p-2 text-left hover:bg-primary-soft" onClick={()=>add(product)}>
            {product.code} · {product.name} · {product.symbol}</button></li>)}</ul>}
      </div>}
      {rows.map((row,index)=>{
        const p=row.product;
        const counted=normalize(row.counted);
        const delta=quantityPattern.test(counted)?quantityText(scaled(counted)-scaled(row.reviewed.quantity)):null;
        const entered=normalize(row.quantity);
        const adjustment=p.serialized?String(row.units.length):entered;
        const expected=mode==="count" ? (delta===null?null:counted) : quantityPattern.test(adjustment)
          ? quantityText(scaled(row.reviewed.quantity)+(direction==="ADJUSTMENT_IN"?scaled(adjustment):-scaled(adjustment))) : null;
        const line = detail?.rows.find(line=>line.productId===p.productId);
        const prices = detail?.prices?.filter(price=>price.lineId===line?.id)??[];
        return <section className={section} key={p.productId}>
          <div className="flex flex-wrap items-center justify-between gap-3"><ProductIdentity code={p.code} name={p.name}/>
            {editing && <Button variant="secondary" onClick={()=>{setRows(rows.filter((_,i)=>i!==index));setDirty(true);}}>Quitar producto</Button>}</div>
          <p>Unidad base · {p.symbol}{editing && " · Saldo revisado "+formatQuantity(row.reviewed.quantity)+" "+p.symbol}</p>
          {editing ? <>
            {mode==="count" ? <label>Cantidad contada<Input inputMode="decimal" value={row.counted} onChange={event=>update(index,{counted:event.target.value})}/></label> :
              !p.serialized && <label>Cantidad de ajuste<Input inputMode="decimal" value={row.quantity} onChange={event=>update(index,{quantity:event.target.value})}/></label>}
            {mode==="count" && <p>Diferencia · {delta===null?"—":formatQuantity(delta)} {p.symbol}</p>}
            {expected!==null && <p>Saldo resultante previsto · {formatQuantity(expected)} {p.symbol}</p>}
            {(mode==="count"||p.serialized) && <div><Button variant="secondary" onClick={()=>refresh(index)}>Consultar saldo y unidades vigentes</Button></div>}
            {p.serialized && <>
              {direction==="ADJUSTMENT_IN" && <div><Button variant="secondary" onClick={()=>update(index,{units:[...row.units,{number:""}]})}>Agregar serie nueva</Button></div>}
              {!!p.available.filter(u=>u.status===(direction==="ADJUSTMENT_IN"?"OUT_OF_STOCK":"IN_STOCK")&&!row.units.some(s=>s.unitId===u.unitId)).length &&
                <label>Unidad existente<select className={field} value="" onChange={event=>{
                  const unit=p.available.find(u=>u.unitId===event.target.value);
                  if(unit) update(index,{units:[...row.units,{unitId:unit.unitId,number:unit.number}]});
                }}><option value="">Selecciona una serie</option>{p.available.filter(u=>u.status===(direction==="ADJUSTMENT_IN"?"OUT_OF_STOCK":"IN_STOCK")&&!row.units.some(s=>s.unitId===u.unitId))
                  .map(u=><option key={u.unitId} value={u.unitId}>{u.number}</option>)}</select></label>}
              {row.units.map((unit,j)=><div className="flex flex-wrap items-center gap-3" key={j}>
                {unit.unitId?<strong>{unit.number}</strong>:<label>Serie nueva<Input value={unit.number}
                  onChange={event=>update(index,{units:row.units.map((s,k)=>k===j?{...s,number:event.target.value}:s)})}/></label>}
                {economic && <label>Costo de la unidad<select className={field} value={unit.costMode??"common"}
                  onChange={event=>update(index,{units:row.units.map((s,k)=>k===j?{...s,costMode:event.target.value as typeof unit.costMode}:s)})}>
                  <option value="common">Regla general de la línea</option>
                  {unit.unitId && <option value="reuse">Costo de última salida</option>}
                  <option value="pending">Pendiente</option><option value="estimated">Estimado</option><option value="documented">Documentado</option>
                </select></label>}
                {economic && (unit.costMode==="estimated" || unit.costMode==="documented") &&
                  <label>Costo unitario<Input inputMode="decimal" value={unit.price??""}
                    onChange={event=>update(index,{units:row.units.map((s,k)=>k===j?{...s,price:event.target.value}:s)})}/></label>}
                {economic && (unit.costMode==="reuse" || unit.costMode==="estimated" || unit.costMode==="documented") &&
                  <label>Justificación<Input value={unit.reason??""}
                    onChange={event=>update(index,{units:row.units.map((s,k)=>k===j?{...s,reason:event.target.value}:s)})}/></label>}
                <Button variant="secondary" onClick={()=>update(index,{units:row.units.filter((_,k)=>k!==j)})}>Quitar unidad</Button>
              </div>)}
              <p>{row.units.length} unidades identificadas.</p>
            </>}
            {economic && <details className="grid gap-3 rounded-lg border border-border p-3">
              <summary className="cursor-pointer">Costos de entrada</summary>
              <label>Tratamiento<select className={field} value={row.costMode}
                onChange={event=>update(index,{costMode:event.target.value as Row["costMode"]})}>
                <option value="automatic">Conservar costo capturado o aplicar regla vigente</option>
                <option value="pending">Pendiente</option><option value="estimated">Estimado</option><option value="documented">Documentado</option>
              </select></label>
              {(row.costMode==="estimated" || row.costMode==="documented") && <label>Costo unitario<Input value={row.price} inputMode="decimal"
                onChange={event=>update(index,{price:event.target.value})}/></label>}
              <label>Justificación de costo<Input value={row.reason} onChange={event=>update(index,{reason:event.target.value})}/></label>
              <label>Origen del costo<Input value={row.source} onChange={event=>update(index,{source:event.target.value})}/></label>
            </details>}
          </> : <>
            <p>Cantidad ajustada · {formatQuantity(row.quantity)} {p.symbol}</p>
            {mode==="count" && <p>Saldo revisado {formatQuantity(row.reviewed.quantity)} · Contado {formatQuantity(row.counted)}</p>}
            {!!row.units.length && <p>Series · {row.units.map(unit=>unit.number).join(", ")}</p>}
          </>}
          {detail?.prices && doc?.type==="ADJUSTMENT_IN" && <ul className="text-sm text-secondary">{prices.map(price=><li key={price.lineUnitId??"common"}>
            {detail.rows.find(r=>r.id===price.lineId)?.selected.find(s=>s.id===price.lineUnitId)?.serialNumber??"Costo capturado"} · {price.unitCost===null?"Pendiente":formatQuantity(price.unitCost)+" "+(detail.currency??"")}
          </li>)}</ul>}
        </section>;
      })}
    </fieldset>
    <div className="flex flex-wrap gap-3">
      {editing && <Button onClick={()=>submit("save")} loading={busy}>Guardar borrador</Button>}
      {detail?.edit && !review && <Button variant="secondary" onClick={()=>submit("discard")} disabled={busy}>Descartar borrador</Button>}
      {detail?.confirm && !review && <Button variant="secondary" disabled={dirty||busy} onClick={()=>setReview(true)}>Revisar confirmación</Button>}
      {review && <><Button variant="secondary" disabled={busy} onClick={()=>setReview(false)}>Volver</Button>
        <Button onClick={()=>submit("confirm")} loading={busy}>Confirmar ajuste</Button></>}
    </div>
  </>;
}
