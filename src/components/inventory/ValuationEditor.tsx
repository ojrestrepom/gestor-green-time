"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Help } from "@/components/help/Help";
import { Input } from "@/components/ui/Input";
import { inventoryRequest, message } from "@/services/initial-inventory.service";
import { valueCommand, type EconomicCommand } from "@/validators/inventory.validation";
import type { ValuationManagement, ValuationPreview } from "@/server/services/valuation-management.service";
import { ListHeading, ProductIdentity } from "./InventoryList";
import { formatMoney, formatQuantity } from "./presentation";

type ValueCommand = Extract<EconomicCommand,{action:"value"}>;
const labels = {COMPLETE:"Completar costo pendiente",CORRECT:"Corregir valoración",RECONCILE:"Conciliar valoración"};
const qualities = {DOCUMENTED:"Documentada",ESTIMATED:"Estimada",PENDING:"Pendiente"};
const panel = "grid gap-4 rounded-xl border border-border bg-surface p-5";
const select = "w-full rounded-lg border border-muted-foreground bg-surface px-3 py-2";

export function ValuationEditor({data}:{data:ValuationManagement}) {
  const router = useRouter();
  const {value,options,unit,currency,decimals} = data;
  const allowed = [
    ...(options.entries.length?["COMPLETE" as const]:[]),
    ...(options.correct?["CORRECT" as const]:[]),
    ...(options.reconcile?["RECONCILE" as const]:[]),
  ];
  const [type,setType] = useState<ValueCommand["type"]>(allowed[0]??"COMPLETE");
  const [entry,setEntry] = useState(options.entries.length===1?options.entries[0].id:"");
  const [basis,setBasis] = useState<"unitCost"|"amount">("unitCost");
  const [cost,setCost] = useState("");
  const [quality,setQuality] = useState<"DOCUMENTED"|"ESTIMATED">("DOCUMENTED");
  const [reason,setReason] = useState("");
  const [review,setReview] = useState<{command:ValueCommand;result:ValuationPreview}>();
  const [busy,setBusy] = useState(false);
  const [done,setDone] = useState(false);
  const [error,setError] = useState("");
  const locked = useRef(false);
  const money = (amount:string)=>formatMoney(amount,currency,decimals);
  const selected = options.entries.find(item=>item.id===entry);

  async function submit() {
    if (locked.current || done) return;
    setError("");
    const command = review?.command??{
      action:"value",id:value.id,version:value.version,quantity:value.quantity,type,
      entryCostId:type==="COMPLETE"?entry:undefined,quality,reason,
      [value.unitId?"unitCost":basis]:cost.trim().replace(",","."),
    };
    const parsed = valueCommand.safeParse(command);
    if (!parsed.success) {
      setError("Selecciona la entrada si corresponde, escribe un costo válido e indica el motivo de la operación.");
      return;
    }
    locked.current=true;setBusy(true);
    try {
      if (review) {
        await inventoryRequest("/api/inventory/valuation",{operation:"confirm",value:parsed.data});
        setDone(true);
      } else {
        const result = await inventoryRequest<ValuationPreview>("/api/inventory/valuation",{operation:"preview",value:parsed.data});
        setReview({command:parsed.data,result});
      }
    } catch(error) {
      setError(message(error));
      setReview(undefined);
    } finally {
      locked.current=false;setBusy(false);
    }
  }

  return <>
    <Link href="/inventory/valuation" className="font-medium text-primary hover:underline">Volver a Valoración</Link>
    <ListHeading title="Gestionar valoración"><Help topic="inventory-valuation"/></ListHeading>
    <section className={panel}>
      <ProductIdentity code={data.code} name={data.name}/>
      {value.unitId && <p>Serie {data.number??"—"} · {[data.warehouse,data.place].filter(Boolean).join(" · ")}</p>}
      <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div><dt className="text-secondary">Existencias actuales</dt><dd className="font-semibold">{formatQuantity(value.quantity)} {unit}</dd></div>
        <div><dt className="text-secondary">Calidad actual</dt><dd className="font-semibold">{qualities[value.quality]}</dd></div>
        <div><dt className="text-secondary">Importe conocido</dt><dd className="font-semibold">{
          value.needsReconciliation || (value.quality==="PENDING" && value.pendingQuantity===value.quantity)
            ? "Sin importe determinable" : money(value.knownAmount)}</dd></div>
        <div><dt className="text-secondary">Cantidad pendiente</dt><dd className="font-semibold">{
          value.needsReconciliation?"Requiere conciliación":formatQuantity(value.pendingQuantity)+" "+unit}</dd></div>
      </dl>
      <p className="text-sm text-secondary">{value.unitId?"La operación se aplica exclusivamente a esta unidad.":"La operación se aplica a la valoración global del producto, incluso si se accedió desde un filtro de ubicación."}</p>
      {value.needsReconciliation && <Alert>El historial incluye salidas con valoración pendiente. Revisa las existencias actuales y registra un importe sustentado para conciliarlas.</Alert>}
    </section>
    {error && <Alert role="alert" variant="error">{error} <Button variant="secondary" size="sm" onClick={()=>router.refresh()}>Consultar estado vigente</Button></Alert>}
    {done ? <Alert variant="success">Valoración registrada. Consulta el resultado actualizado en Valoración.</Alert> : !allowed.length ?
      <Alert>El estado o historial de esta valoración no permite una operación económica en este momento.</Alert> :
      review ? <section className={panel}>
        <h2 className="text-lg font-semibold">{labels[review.command.type]}</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="text-secondary">Cantidad que se valora</dt><dd>{formatQuantity(review.result.quantity)} {unit}</dd></div>
          <div><dt className="text-secondary">Importe registrado</dt><dd>{money(review.result.amount)}</dd></div>
          <div><dt className="text-secondary">Importe conocido resultante</dt><dd>{money(review.result.known)}</dd></div>
          <div><dt className="text-secondary">Cantidad pendiente resultante</dt><dd>{formatQuantity(review.result.pending)} {unit}</dd></div>
          <div><dt className="text-secondary">Calidad resultante</dt><dd>{qualities[review.result.quality]}</dd></div>
          <div><dt className="text-secondary">Motivo y soporte</dt><dd>{review.command.reason}</dd></div>
        </dl>
        <Alert>La confirmación registra un evento económico y actualiza la valoración vigente. Las cantidades físicas y el Kardex se conservan.</Alert>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={busy} onClick={()=>setReview(undefined)}>Volver a editar</Button>
          <Button loading={busy} onClick={submit}>Confirmar valoración</Button>
        </div>
      </section> : <fieldset className={panel+" sm:grid-cols-2"} disabled={busy}>
        <label className="grid gap-2">Operación<select className={select} value={type} onChange={event=>{setType(event.target.value as ValueCommand["type"]);setCost("");}}>
          {allowed.map(option=><option key={option} value={option}>{labels[option]}</option>)}
        </select></label>
        {type==="COMPLETE" && <label className="grid gap-2">Entrada pendiente<select className={select} value={entry} onChange={event=>setEntry(event.target.value)}>
          <option value="">Selecciona la entrada</option>
          {options.entries.map(item=><option key={item.id} value={item.id}>{item.code} · {formatQuantity(item.quantity)} {unit}</option>)}
        </select></label>}
        <label className="grid gap-2">Calidad del costo<select className={select} value={quality} onChange={event=>setQuality(event.target.value as typeof quality)}>
          <option value="DOCUMENTED">Documentada</option><option value="ESTIMATED">Estimada</option>
        </select></label>
        {!value.unitId && <label className="grid gap-2">Forma de registro<select className={select} value={basis} onChange={event=>{setBasis(event.target.value as typeof basis);setCost("");}}>
          <option value="unitCost">Costo unitario</option><option value="amount">Importe de la cantidad evaluada</option>
        </select></label>}
        <label className="grid gap-2">{value.unitId || basis==="unitCost"?"Costo unitario":"Importe total"} en {currency}
          <Input inputMode="decimal" value={cost} onChange={event=>setCost(event.target.value)} placeholder="0,00"/>
        </label>
        <label className="grid gap-2 sm:col-span-2">Motivo y referencia del soporte
          <textarea className={select} rows={3} value={reason} onChange={event=>setReason(event.target.value)} maxLength={4000}/>
        </label>
        {selected && type==="COMPLETE" && <p className="text-sm text-secondary sm:col-span-2">Esta entrada representa {formatQuantity(selected.quantity)} {unit} pendientes.</p>}
        <div className="sm:col-span-2"><Button loading={busy} onClick={submit}>Revisar operación</Button></div>
      </fieldset>}
  </>;
}
