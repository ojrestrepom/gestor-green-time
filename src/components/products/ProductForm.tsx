"use client";

import { useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Help } from "@/components/help/Help";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { capabilities, capabilityKeys, initialCapabilities } from "@/constants/products";
import type { ProductView } from "@/server/services/product.service";
import type { ProductCommand } from "@/validators/product.validation";

export const selectStyle = "min-h-10 min-w-0 w-full rounded-lg border border-muted-foreground bg-surface px-3 text-sm";
export type Mode = "create" | "update" | "code" | "status";
type Props = { data: ProductView; mode: Mode; busy: boolean; cancel: () => void; save: (command: ProductCommand) => void };

export function ProductForm({ data, mode, busy, cancel, save }: Props) {
  const row = "product" in data ? data.product : undefined;
  const [manual, setManual] = useState(mode === "code");
  const [flags, setFlags] = useState(() => row ?? initialCapabilities);
  const labels = { create: "Nuevo producto", update: "Editar información general", code: "Cambiar código",
    status: row?.isActive ? "Inactivar producto" : "Activar producto" };
  const general = mode === "update" || mode === "create";

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (field: string) => String(form.get(field) ?? "").trim();
    if (mode === "code" && row) return save({ action: mode, id: row.id, code: value("code") });
    if (mode === "status" && row) return save({ action: mode, id: row.id, active: !row.isActive });
    const { isPurchasable, isManufacturable, isSellable, tracksInventory, requiresSerialNumber } = flags;
    const input = { name: value("name"), description: value("description") || null,
      categoryId: value("categoryId"), baseUnitId: value("baseUnitId"),
      isPurchasable, isManufacturable, isSellable, tracksInventory, requiresSerialNumber };
    if (row) save({ action: "update", id: row.id, input });
    else save({ action: "create", code: manual ? value("code") : null, input });
  }

  const options = (items: ProductView["units"], current?: string) => items
    .filter(item => item.active || item.id === current)
    .map(item => <option key={item.id} value={item.id}>{item.name} · {item.code}{item.active ? "" : " (inactivo)"}</option>);
  const missing = !row && (!data.categories.some(c => c.active) || !data.units.some(u => u.active));
  return (
    <form onSubmit={submit} className="grid max-w-3xl gap-5 rounded-xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{labels[mode]}</h2>
        <Help topic="references" />
      </div>
      {missing && <Alert role="alert" variant="error">Se necesita al menos una categoría de productos y una unidad de medida activas en Catálogos.</Alert>}
      <fieldset disabled={busy} className="grid min-w-0 gap-4">
        {mode === "status" && <p className="wrap-anywhere">¿Deseas {row?.isActive ? "inactivar" : "activar"} {row?.name} ({row?.currentCode})?</p>}
        {mode === "create" && <div className="grid gap-2 font-medium"><div><label htmlFor="code-mode">Asignación del código</label><Help hint={["references", "Asignación del código"]} /></div>
          <select id="code-mode" className={selectStyle} value={manual ? "manual" : "auto"} onChange={e => setManual(e.target.value === "manual")}>
            <option value="auto">Automático · consecutivo PRD</option><option value="manual">Manual</option>
          </select>
        </div>}
        {manual && <FormField hint={["references", "Identidad e historial"]} label={row ? "Nuevo código comercial" : "Código comercial"}
          description="Hasta 50 caracteres. Usa letras A-Z, números, punto, guion o guion bajo. Se guardará en mayúsculas.">
          <Input name="code" pattern=" *[A-Za-z0-9._\-]{1,50} *" required autoComplete="off" />
        </FormField>}
        {general && <>
          <FormField hint={["references", "¿Cuándo separarlas?"]} label="Nombre"><Input name="name" required maxLength={200} defaultValue={row?.name} /></FormField>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="grid min-w-0 content-start gap-2"><div><label htmlFor="product-category">Categoría *</label><Help hint={["references", "Categoría"]} /></div>
              <select id="product-category" className={selectStyle} name="categoryId" required defaultValue={row?.categoryId ?? ""}>
                <option value="">Selecciona una categoría</option>{options(data.categories, row?.categoryId)}
              </select>
            </div>
            <div className="grid min-w-0 gap-2"><div><label htmlFor="product-unit">Unidad base *</label><Help hint={["references", "Unidad base"]} /></div>
              <select id="product-unit" className={selectStyle} name="baseUnitId" required defaultValue={row?.baseUnitId ?? ""}>
                <option value="">Selecciona una unidad</option>{options(data.units, row?.baseUnitId)}
              </select>
              <small className="text-secondary">Unidad en la que se expresarán las cantidades de esta referencia.</small>
            </div>
          </div>
          <label className="grid gap-2">Descripción opcional
            <textarea name="description" className={selectStyle + " py-2"} rows={3} maxLength={2000} defaultValue={row?.description ?? ""} />
          </label>
          <fieldset>
            <legend className="font-semibold">Capacidades operativas</legend>
            <p className="my-2 text-sm text-secondary">Puedes combinar capacidades o dejar todas desactivadas. La serie exige control de inventario.</p>
            <div className="flex flex-wrap gap-4">
              {capabilityKeys.map(key => <div key={key} className="flex items-center"><label className="flex items-center gap-2">
                <input type="checkbox" checked={flags[key]} className="size-4 accent-primary"
                  disabled={key === "tracksInventory" && flags.requiresSerialNumber}
                  onChange={e => setFlags({ ...flags, [key]: e.target.checked,
                    tracksInventory: key === "tracksInventory" ? e.target.checked :
                      flags.tracksInventory || (key === "requiresSerialNumber" && e.target.checked) })} />
                {capabilities[key]}
              </label><Help hint={["capabilities", capabilities[key]]} /></div>)}
            </div>
          </fieldset>
        </>}
      </fieldset>
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="secondary" disabled={busy} onClick={cancel}>Cancelar</Button>
        <Button type="submit" loading={busy} disabled={missing} variant={mode === "status" && row?.isActive ? "danger" : "primary"}>
          {mode === "status" ? "Confirmar" : mode === "create" ? "Crear producto" : "Guardar cambios"}
        </Button>
      </div>
    </form>
  );
}
