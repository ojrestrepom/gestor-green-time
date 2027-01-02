"use client";

import Image from "next/image";
import { useState, type FormEvent, type ReactNode } from "react";
import { Alert } from "@/components/ui/Alert";
import { Help } from "@/components/help/Help";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { PERMISSIONS as P } from "@/constants/permissions";
import type { ProductDetail } from "@/server/services/product.service";
import { fileUrl, saveInformation } from "@/services/products.service";
import type { InformationCommand } from "@/validators/product-information.validation";
import { ProductStock } from "./ProductStock";
import { ProductBoms } from "./ProductBoms";
import { selectStyle } from "./ProductForm";

const guides = {
  General: "references", Especificaciones: "specifications", Comercial: "commercial",
  Archivos: "files", Composición: "composition",
} as const;
const sections = Object.keys(guides) as (keyof typeof guides)[];
const panel = "grid min-w-0 gap-4 rounded-xl border border-border bg-surface p-5";
const amountPattern = "[0-9]+([.,][0-9]+)?";
type Save = (command: InformationCommand | File[]) => Promise<boolean>;
type Props = { data: ProductDetail; save: Save };

export function ProductSections({ data, children, refresh }: {
  data: ProductDetail; children: ReactNode; refresh: () => void;
}) {
  const [section, setSection] = useState<keyof typeof guides | "Inventario">("General");
  const [openedBoms, setOpenedBoms] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { product, permissions, minimumStock } = data;
  const unit = data.units.find(u => u.id === product.baseUnitId)?.name;
  const editable = permissions.includes(P.PRODUCTS_UPDATE);

  const save: Save = async command => {
    if (busy) return false;
    setError("");
    setNotice("");
    const list = Array.isArray(command) ? command : [command];
    let count = 0;
    try {
      for (const item of list) {
        setBusy(item instanceof File ? `Cargando ${count + 1} de ${list.length} · ${item.name}` : "Guardando…");
        const failure = await saveInformation(product.id, item);
        if (failure) {
          setError((count ? `Se guardaron ${count} archivos. ` : "") + failure);
          if (count) refresh();
          return false;
        }
        count++;
      }
      setNotice("Cambios guardados.");
      refresh();
      return true;
    } catch {
      setError("No se pudo confirmar el resultado. Comprueba la ficha antes de repetir la operación.");
      refresh();
      return false;
    } finally {
      setBusy("");
    }
  };

  return <div className="grid min-w-0 max-w-4xl gap-4">
    <nav className="flex flex-wrap gap-2" aria-label="Secciones del producto">
      {sections.map(label => <Button key={label} variant={section === label ? "primary" : "secondary"}
        aria-pressed={section === label} disabled={!!busy} onClick={() => {
          if (label === "Composición") setOpenedBoms(true);
          setSection(label);
          setError("");
          setNotice("");
        }}>{label}</Button>)}
      {product.tracksInventory && permissions.includes(P.INVENTORY_READ) &&
        <Button variant={section==="Inventario"?"primary":"secondary"} aria-pressed={section==="Inventario"} disabled={!!busy}
          onClick={()=>{setSection("Inventario");setError("");setNotice("");}}>Inventario</Button>}
      {section !== "Inventario" && <Help topic={guides[section]} />}
    </nav>
    {error && <Alert role="alert" variant="error">{error}</Alert>}
    {busy && <Alert role="status">{busy}</Alert>}
    {notice && <Alert role="status" variant="success">{notice}</Alert>}
    <fieldset className="min-w-0" disabled={!!busy}>
      <div hidden={section !== "General"}>
        {children}
        <form className={panel + " mt-4"} key={product.baseUnitId + minimumStock} onSubmit={e => {
          e.preventDefault();
          const amount = String(new FormData(e.currentTarget).get("minimum")).trim();
          void save({ action: "minimum", id: product.id, baseUnitId: product.baseUnitId, minimumStock: amount || null });
        }}>
          <h2 className="text-lg font-semibold">Inventario mínimo</h2>
          {editable ? <>
            <FormField hint={["references", "Inventario mínimo"]} label={"Cantidad en " + unit} description="Solo es un indicador. Deja el campo vacío si no está definido. Cero es un valor válido.">
              <Input name="minimum" inputMode="decimal" pattern={amountPattern} maxLength={200} defaultValue={minimumStock ?? ""} />
            </FormField>
            <div><Button type="submit">Guardar mínimo</Button></div>
          </> : <p>{minimumStock === null ? "Sin definir" : minimumStock + " · " + unit}</p>}
        </form>
      </div>
      <div hidden={section !== "Especificaciones"}><Specifications data={data} save={save} /></div>
      <div hidden={section !== "Comercial"}>
        <Commercial key={JSON.stringify([product.baseUnitId, data.referenceSalePrice, data.saleCurrencyId, data.salePriceIncludesTax])}
          data={data} save={save} />
      </div>
      <div hidden={section !== "Archivos"}><Files data={data} save={save} /></div>
      {section==="Inventario" && product.tracksInventory && permissions.includes(P.INVENTORY_READ) &&
        <ProductStock key={product.id} product={product.id} serialized={product.requiresSerialNumber} economic={permissions.includes(P.INVENTORY_READ_COSTS)}/>}
      <div hidden={section !== "Composición"}>{openedBoms && <ProductBoms productId={product.id} />}</div>
    </fieldset>
  </div>;
}

function Specifications({ data, save }: Props) {
  const { specifications, product } = data;
  const [editing, setEditing] = useState<string>();
  const current = specifications.find(s => s.id === editing);
  const canEdit = data.permissions.includes(P.PRODUCTS_UPDATE);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const value = (key: string) => String(fields.get(key)).trim();
    if (await save({ action: "specification", id: product.id, specificationId: current?.id ?? null,
      input: { name: value("name"), value: value("value"), unit: value("unit") || null, sortOrder: Number(value("order")) },
    })) setEditing(undefined);
  }
  return <section className={panel}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">Especificaciones</h2>
      {canEdit && !editing && <Button onClick={() => setEditing("new")}>Agregar característica</Button>}
    </div>
    {canEdit && editing && <form key={editing} onSubmit={submit} className="grid gap-3 rounded-lg bg-background p-4 sm:grid-cols-2">
      <FormField hint={["specifications", "Característica"]} label="Característica"><Input name="name" required maxLength={200} defaultValue={current?.name} /></FormField>
      <FormField hint={["specifications", "Valor"]} label="Valor"><Input name="value" required maxLength={1500} defaultValue={current?.value} /></FormField>
      <FormField hint={["specifications", "Unidad opcional"]} label="Unidad opcional"><Input name="unit" maxLength={100} defaultValue={current?.unit ?? ""} /></FormField>
      <FormField hint={["specifications", "Orden"]} label="Orden" description="Los números menores se muestran primero.">
        <Input name="order" type="number" required min={0} max={2147483647}
          defaultValue={current?.sortOrder ?? Math.min(2147483647, (specifications.at(-1)?.sortOrder ?? 0) + 1)} />
      </FormField>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit">Guardar característica</Button>
        <Button variant="secondary" onClick={() => setEditing(undefined)}>Cancelar</Button>
      </div>
    </form>}
    {!specifications.length && <p className="text-secondary">No hay características registradas.</p>}
    <ol className="divide-y divide-border">
      {specifications.map(s => <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div className="min-w-0 wrap-anywhere"><p className="font-semibold">{s.sortOrder} · {s.name}</p><p>{s.value} {s.unit}</p></div>
        {canEdit && !editing && <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setEditing(s.id)}>Editar</Button>
          <Button variant="ghost" size="sm" onClick={() => {
            if (window.confirm("¿Eliminar la característica " + s.name + "?")) {
              void save({ action: "remove-specification", id: product.id, specificationId: s.id });
            }
          }}>Eliminar</Button>
        </div>}
      </li>)}
    </ol>
  </section>;
}

function Commercial({ data, save }: Props) {
  const { product, currencies, referenceSalePrice, saleCurrencyId, salePriceIncludesTax } = data;
  const unit = data.units.find(u => u.id === product.baseUnitId)?.name;
  const currency = currencies.find(c => c.id === saleCurrencyId);
  const tax = salePriceIncludesTax === null ? "" : salePriceIncludesTax ? "yes" : "no";
  const canEdit = data.permissions.includes(P.PRODUCTS_MANAGE_PRICES);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void save({ action: "price", id: product.id, baseUnitId: product.baseUnitId,
      price: { referenceSalePrice: String(form.get("price")), saleCurrencyId: String(form.get("currency")),
        salePriceIncludesTax: form.get("tax") === "yes" } });
  }
  return <section className={panel}>
    <h2 className="text-lg font-semibold">Precio de venta de referencia</h2>
    <p className="text-secondary">{referenceSalePrice === null ? "Sin definir" :
      `${referenceSalePrice} ${currency?.code} por ${unit} · ${salePriceIncludesTax ? "Incluye" : "No incluye"} impuestos`}</p>
    {canEdit && <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <FormField hint={["commercial", "Precio por unidad"]} label={"Precio por " + unit} description="Usa punto o coma decimal, sin separadores de miles.">
        <Input required name="price" inputMode="decimal" maxLength={200} pattern={amountPattern} defaultValue={referenceSalePrice ?? ""} />
      </FormField>
      <div className="grid content-start gap-2"><div><label htmlFor="price-currency">Moneda *</label><Help hint={["commercial", "Moneda"]} /></div>
        <select id="price-currency" className={selectStyle} name="currency" required defaultValue={saleCurrencyId ?? currencies.find(c => c.base)?.id ?? ""}>
          <option value="">Elige una moneda</option>
          {currencies.filter(c => c.active || c.id === saleCurrencyId).map(c =>
            <option key={c.id} value={c.id}>{c.code} · {c.decimals} decimales{!c.active && " (inactiva)"}</option>)}
        </select>
      </div>
      <div className="grid gap-2"><div><label htmlFor="price-tax">Impuestos *</label><Help hint={["commercial", "Impuestos"]} /></div>
        <select id="price-tax" className={selectStyle} required name="tax" defaultValue={tax}>
          <option value="">Selecciona una opción</option><option value="yes">Incluidos</option><option value="no">No incluidos</option>
        </select>
      </div>
      <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
        <Button type="submit">Guardar precio</Button>
        {referenceSalePrice !== null && <Button variant="secondary" onClick={() => {
          if (window.confirm("¿Retirar el precio de referencia?")) {
            void save({ action: "price", id: product.id, baseUnitId: product.baseUnitId, price: null });
          }
        }}>Retirar precio</Button>}
      </div>
    </form>}
  </section>;
}

function Files({ data, save }: Props) {
  const canEdit = data.permissions.includes(P.PRODUCTS_MANAGE_FILES);
  const id = data.product.id;
  return <section className={panel}>
    <h2 className="text-lg font-semibold">Imágenes y documentos<Help hint={["files", "Imagen principal"]} /></h2>
    {canEdit && <form className="grid gap-3 rounded-lg bg-background p-4" onSubmit={async e => {
      e.preventDefault();
      const form = e.currentTarget;
      const input = form.elements.namedItem("files") as HTMLInputElement;
      if (input.files?.length && await save(Array.from(input.files))) form.reset();
    }}>
      <FormField hint={["files", "Archivos asociados"]} label="Selecciona uno o varios archivos" description="JPEG, PNG o WebP hasta 10 MB por imagen. PDF hasta 25 MB por documento.">
        <Input type="file" name="files" accept="image/png,image/jpeg,image/webp,application/pdf" required multiple
          className="file:mr-3 file:font-semibold file:text-primary" />
      </FormField>
      <div><Button type="submit">Cargar archivos</Button></div>
    </form>}
    {!data.files.length && <p className="text-secondary">No hay archivos asociados.</p>}
    <ul className="divide-y divide-border">
      {data.files.map(file => {
        const url = fileUrl(id, file.id);
        const image = file.kind === "IMAGE";
        return <li key={file.id} className="flex flex-wrap items-center gap-4 py-3">
          {image && <a href={url} target="_blank" rel="noreferrer">
            <Image unoptimized width={84} height={84} alt={"Abrir " + file.originalName}
              className="size-20 rounded-lg object-cover" src={url + "&thumbnail=1"} />
          </a>}
          <div className="min-w-0 flex-1 basis-44 wrap-anywhere">
            <p className="font-medium">{file.originalName}</p>
            <p className="text-sm text-secondary">{Math.ceil(file.sizeBytes / 1024)} KB{file.isPrimary && " · Imagen principal"}</p>
            <a className="text-sm font-medium text-primary underline" href={url + "&download=1"} download>
              {image ? "Descargar" : "Descargar PDF"}
            </a>
          </div>
          {canEdit && <div className="flex flex-wrap gap-2">
            {image && !file.isPrimary && <Button variant="secondary" size="sm"
              onClick={() => void save({ action: "primary", id, fileId: file.id })}>Usar como principal</Button>}
            <Button variant="ghost" size="sm" onClick={() => {
              if (window.confirm("¿Retirar " + file.originalName + " de esta referencia?")) {
                void save({ action: "remove-file", id, fileId: file.id });
              }
            }}>Retirar</Button>
          </div>}
        </li>;
      })}
    </ul>
  </section>;
}
