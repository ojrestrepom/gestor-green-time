"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Help } from "@/components/help/Help";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { ancestors, hierarchical, magnitudes, type Category, type Catalog } from "@/constants/catalogs";
import type { CatalogRow } from "@/server/services/catalog.service";
import { requestCatalog, type Mutation } from "@/services/catalogs.service";

export const selectStyle = "min-h-10 w-full min-w-0 rounded-lg border border-muted-foreground bg-surface px-3 text-sm";
export type Selection = { mode: "create"; row?: undefined } | { mode: "update" | "status" | "base"; row: CatalogRow };

type Props = {
  catalog: Catalog; warehouseId?: string; nodes: Map<string, Category>; selected: Selection;
  onClose: (message?: string) => void;
};

export function CatalogDialog({ catalog, warehouseId, nodes, selected, onClose }: Props) {
  const { mode, row } = selected;
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const statusLabel = row?.isActive ? "Inactivar" : "Activar";
  const title = { create: "Nuevo registro", update: "Editar registro", status: statusLabel + " registro", base: "Cambiar moneda base" }[mode];
  const currency = catalog === "currencies", unit = catalog === "units-of-measure";

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  function close() {
    if (!busy) onClose(uncertain ? "Comprueba el listado antes de repetir la operación." : undefined);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || uncertain) return;
    const scope = { catalog, warehouseId };
    const form = new FormData(e.currentTarget);
    let command: Mutation;
    if (mode === "status") command = { ...scope, action: mode, id: row.id, active: !row.isActive };
    else if (mode === "base") command = { action: mode, catalog: "currencies", id: row.id };
    else {
      const input: Record<string, unknown> = Object.fromEntries(form);
      if (unit) input.allowsFractions = form.has("allowsFractions");
      if (hierarchical(catalog)) input.parentId = form.get("parentId") || null;
      if (currency) {
        input.decimalPlaces = Number(form.get("decimalPlaces"));
        if (!Intl.supportedValuesOf("currency").includes(String(input.code).trim().toUpperCase())) {
          setError("Ingresa un código de moneda ISO 4217 válido.");
          return;
        }
      }
      command = mode === "create" ? { ...scope, action: mode, input } : { ...scope, action: mode, input, id: row.id };
    }
    setBusy(true);
    setError("");
    try {
      const result = await requestCatalog(command);
      if (!result.ok) setError(result.message);
      else onClose(mode === "create" ? "Registro creado." : "Cambios guardados.");
    } catch {
      setUncertain(true);
      setError("No se pudo confirmar el resultado. Cierra para consultar de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="catalog-title" onCancel={e => { e.preventDefault(); close(); }}
      className="m-auto max-h-[90dvh] w-[min(94vw,34rem)] rounded-xl bg-surface p-6 text-inherit shadow-xl backdrop:bg-black/45">
      <div className="mb-5 flex items-center justify-between">
        <h2 id="catalog-title" className="text-xl font-semibold">{title}</h2>
        <Help topic={catalog} />
        <Button variant="ghost" icon={X} aria-label="Cerrar" disabled={busy} onClick={close} />
      </div>
      <form onSubmit={submit} className="grid gap-4 wrap-anywhere">
        {mode === "status" ? <p>¿Deseas {statusLabel.toLowerCase()} {row.name} ({row.code})?</p>
          : mode === "base" ? <p>¿Usar {row.name} ({row.code}) como moneda base de la instalación?<Help hint={["currencies", "Moneda base"]} /></p> : (
          <fieldset className="grid min-w-0 gap-4" disabled={busy || uncertain}>
            <FormField hint={currency ? ["currencies", "Código y símbolo"] : catalog === "locations" ? ["locations", "Ubicación"] : ["catalogs", "Código"]} label="Código" description={currency ? "Tres letras según ISO 4217, por ejemplo COP." :
              catalog === "locations" ? "Único dentro de esta bodega." : "Único dentro del catálogo."}>
              <Input name="code" required maxLength={currency ? 3 : 200} defaultValue={row?.code} />
            </FormField>
            <FormField hint={["catalogs", "Nombre"]} label="Nombre"><Input name="name" maxLength={200} required defaultValue={row?.name} /></FormField>
            {hierarchical(catalog) && <div className="grid min-w-0 gap-2"><div><label htmlFor="category-parent">Categoría superior</label><Help hint={catalog === "expense-categories" ? ["expense-categories", "Categoría superior"] : ["product-categories", "Categoría superior"]} /></div>
              <select id="category-parent" name="parentId" defaultValue={row?.parentId ?? ""} className={selectStyle}>
                <option value="">Sin categoría superior</option>
                {Array.from(nodes.values()).map(node => {
                  const path = ancestors(node.id, nodes);
                  return path.some(n => n.id === row?.id) ? null :
                    <option key={node.id} value={node.id}>{path.map(n => n.name).join(" / ")}</option>;
                })}
              </select>
            </div>}
            {(catalog === "warehouses" || catalog === "locations") &&
              <label className="grid gap-2">Descripción (opcional)
                <textarea className={selectStyle} name="description" maxLength={2000} defaultValue={row?.description ?? ""} />
              </label>}
            {catalog === "warehouses" && <div className="grid gap-2"><div><label htmlFor="warehouse-kind">Tipo de bodega</label><Help hint={["warehouses", "Tipo de bodega"]} /></div>
              <select id="warehouse-kind" className={selectStyle} name="kind" defaultValue={row?.kind}>
                <option value="PHYSICAL">Física</option><option value="VIRTUAL">Virtual</option>
              </select>
              {!row && <small>Se creará automáticamente la ubicación General.</small>}
            </div>}
            {(currency || unit) && <FormField label="Símbolo">
              <Input name="symbol" maxLength={200} required defaultValue={row?.symbol} />
            </FormField>}
            {currency && <FormField hint={["currencies", "Decimales monetarios"]} label="Decimales monetarios">
              <Input name="decimalPlaces" type="number" min={0} max={32767} required defaultValue={row?.decimalPlaces ?? 2} />
            </FormField>}
            {unit && <>
              <div className="grid gap-2"><div><label htmlFor="unit-magnitude">Magnitud</label><Help hint={["units-of-measure", "Magnitud"]} /></div>
                <select id="unit-magnitude" name="magnitude" className={selectStyle} defaultValue={row?.magnitude}>
                  {Object.entries(magnitudes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </div>
              <div><label><input type="checkbox" name="allowsFractions" defaultChecked={row?.allowsFractions} /> Admite cantidades fraccionarias</label><Help hint={["units-of-measure", "Admite cantidades fraccionarias"]} /></div>
            </>}
          </fieldset>
        )}
        {error && <Alert role="alert" variant="error">{error}</Alert>}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" onClick={close} disabled={busy}>{uncertain ? "Cerrar" : "Cancelar"}</Button>
          {!uncertain && <Button type="submit" loading={busy} variant={mode === "status" && row.isActive ? "danger" : "primary"}>
            {mode === "status" ? statusLabel : mode === "base" ? "Cambiar moneda base" : "Guardar"}
          </Button>}
        </div>
      </form>
    </dialog>
  );
}
