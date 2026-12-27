"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert } from "@/components/ui/Alert";
import { Help } from "@/components/help/Help";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { PERMISSIONS as P } from "@/constants/permissions";
import type { BomView } from "@/server/services/product-bom.service";
import type { ProductView } from "@/server/services/product.service";
import { requestBoms, requestProducts } from "@/services/products.service";
import type { BomCommand } from "@/validators/product-bom.validation";
import { selectStyle } from "./ProductForm";

type Version = NonNullable<BomView["selected"]>;
type Line = Version["items"][number];
type Editor = "header" | "add" | Line;
type Save = (command: Exclude<BomCommand, { action: "list" }>) => void;
const labels = { DRAFT: "Borrador", ACTIVE: "Vigente", ARCHIVED: "Archivada" };
const decimal = "[0-9]+([.,][0-9]+)?";
const panel = "grid min-w-0 gap-4 rounded-lg bg-background p-4 sm:grid-cols-2";
const quantity = (value: string, unit: Version["unit"]) => value + " " + unit.unitSymbol + " · " + unit.unitName;

function HeaderForm({ data, save, close }: { data: BomView; save: Save; close: () => void }) {
  const draft = data.selected?.status === "DRAFT" ? data.selected : null;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = { unitId: data.output.unitId, outputQuantity: String(form.get("quantity")),
      description: String(form.get("description")).trim() || null };
    save(draft ? { action: "update", bomId: draft.id, ...values }
      : { action: "create", productId: data.output.id, ...values });
  }
  return <form className={panel} onSubmit={submit}>
    <FormField hint={["composition", "Cantidad de salida"]} label={"Cantidad de salida · " + data.output.unitName} description="Cantidad resultante para el conjunto de componentes indicado.">
      <Input name="quantity" inputMode="decimal" pattern={decimal} maxLength={200} required defaultValue={draft?.outputQuantity ?? "1"} />
    </FormField>
    <FormField hint={["composition", "Descripción opcional"]} label="Descripción opcional">
      <Input name="description" maxLength={1500} defaultValue={draft?.description ?? ""} />
    </FormField>
    <div className="flex flex-wrap gap-2 sm:col-span-2">
      <Button type="submit">{draft ? "Guardar cabecera" : "Crear borrador"}</Button>
      <Button variant="secondary" onClick={close}>Cancelar</Button>
    </div>
  </form>;
}

type Choice = { id: string; code: string; name: string; unitId: string; unit: string };

function Selector({ productId, choose }: { productId: string; choose: (value: Choice) => void }) {
  const [query, setQuery] = useState({ search: "", page: 1 });
  const [result, setResult] = useState<Extract<ProductView, { items: unknown }>>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        const response = await requestProducts({ action: "list", ...query, status: "active", categoryId: null, capabilities: [] }, signal);
        if (signal.aborted) return;
        if (response.ok && "items" in response.data) setResult(response.data);
        else setError(response.ok ? "Respuesta inesperada." : response.error);
      } catch {
        if (!signal.aborted) setError("No se pudieron consultar los componentes.");
      }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);
  function search(value: string, page = 1) {
    setResult(undefined);
    setError("");
    setQuery({ search: value, page });
  }
  const options = result?.items.filter(i => i.id !== productId);
  return <div className="grid gap-2">
    <FormField hint={["components", "Buscar componente"]} label="Buscar componente">
      <Input type="search" value={query.search} placeholder="Código actual, anterior o nombre" maxLength={254}
        onChange={e => search(e.target.value)} />
    </FormField>
    {error ? <Alert role="alert" variant="error">{error}</Alert> : !result ? <p role="status">Consultando…</p> :
      <>
        <div className="grid max-h-48 overflow-auto rounded-lg border border-border bg-surface">
          {options?.length ? options.map(i => <button type="button" key={i.id}
            className="border-b border-border p-2 text-left text-sm wrap-anywhere hover:bg-primary-soft"
            onClick={() => choose({ id: i.id, name: i.name, code: i.currentCode, unitId: i.unitId, unit: i.unit })}>
            <strong>{i.currentCode}</strong> · {i.name} · {i.unit}{i.historical && " (anterior: " + i.historical + ")"}
          </button>) : <p className="p-3">No se encontraron otros productos activos.</p>}
        </div>
        {result.pages > 1 && <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" disabled={result.page === 1}
            onClick={() => search(query.search, result.page - 1)}>Anterior</Button>
          {result.page} de {result.pages}
          <Button size="sm" variant="secondary" disabled={result.page === result.pages}
            onClick={() => search(query.search, result.page + 1)}>Siguiente</Button>
        </div>}
      </>}
  </div>;
}

function ItemForm({ productId, version, line, save, close }: {
  productId: string; version: Version; line?: Line; save: Save; close: () => void;
}) {
  const [choice, setChoice] = useState<Choice | undefined>(line ? {
    id: line.componentId, name: line.name, code: line.code, unit: line.unit.unitName!, unitId: line.unit.unitId!,
  } : undefined);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!choice) return;
    const form = new FormData(event.currentTarget);
    save({ action: "item", bomId: version.id, itemId: line?.id ?? null, componentId: choice.id, unitId: choice.unitId,
      quantity: String(form.get("quantity")), sortOrder: Number(form.get("order")), notes: String(form.get("notes")).trim() || null });
  }
  return <form className={panel} onSubmit={submit}>
    <div className="sm:col-span-2">
      {choice ? <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="wrap-anywhere">{choice.code} · {choice.name}</strong>
        <Button variant="secondary" size="sm" onClick={() => setChoice(undefined)}>Cambiar componente</Button>
      </div> : <Selector productId={productId} choose={setChoice} />}
    </div>
    <FormField hint={["components", "Cantidad"]} label={choice ? "Cantidad · " + choice.unit : "Cantidad"}>
      <Input name="quantity" required inputMode="decimal" maxLength={200} pattern={decimal}
        key={choice?.id} defaultValue={line && choice?.id === line.componentId ? line.quantity : ""} />
    </FormField>
    <FormField hint={["components", "Orden"]} label="Orden" description="Los números menores aparecen primero.">
      <Input type="number" name="order" min={0} max={2147483647} required
        defaultValue={line?.sortOrder ?? Math.min(2147483647, (version.items.at(-1)?.sortOrder ?? 0) + 1)} />
    </FormField>
    <div className="sm:col-span-2"><FormField hint={["components", "Notas opcionales"]} label="Notas opcionales">
      <Input name="notes" maxLength={1500} defaultValue={line?.notes ?? ""} />
    </FormField></div>
    <div className="flex flex-wrap gap-2 sm:col-span-2">
      <Button type="submit" disabled={!choice}>Guardar componente</Button>
      <Button variant="secondary" onClick={close}>Cancelar</Button>
    </div>
  </form>;
}

export function ProductBoms({ productId }: { productId: string }) {
  const [query, setQuery] = useState<{ bomId?: string }>({});
  const [data, setData] = useState<BomView>();
  const [editor, setEditor] = useState<Editor>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const result = await requestBoms({ action: "list", productId, ...query }, signal);
        if (signal.aborted) return;
        if (result.ok && "versions" in result.data) setData(result.data);
        else {
          setData(undefined);
          setError(result.ok ? "Respuesta inesperada." : result.error);
        }
      } catch {
        if (!signal.aborted) {
          setData(undefined);
          setError("No se pudo consultar la composición.");
        }
      } finally {
        if (!signal.aborted) setBusy(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [productId, query]);

  function edit(value?: Editor) {
    setEditor(value);
    setNotice("");
    setError("");
  }

  function select(bomId?: string) {
    edit();
    setBusy(true);
    setQuery({ bomId });
  }

  const save: Save = async command => {
    if (busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const response = await requestBoms(command);
      if (response.ok && "bomId" in response.data) {
        select(response.data.bomId);
        setNotice(command.action === "publish" ? "Versión publicada." : "Cambios guardados.");
        return;
      }
      if (!response.ok && response.code === "FORBIDDEN") select();
      setError(response.ok ? "Respuesta inesperada." : response.error);
    } catch {
      select(query.bomId);
      setError("No se pudo confirmar el resultado. Revisa la versión antes de repetir la operación.");
      return;
    }
    setBusy(false);
  };

  const version = data?.selected;
  const draft = data?.versions.find(v => v.status === "DRAFT");
  const active = data?.versions.find(v => v.status === "ACTIVE");
  const manage = data?.permissions.includes(P.PRODUCTS_MANAGE_BOMS);
  const editable = manage && version?.status === "DRAFT";
  const publish = version?.status === "DRAFT" && data?.permissions.includes(P.PRODUCTS_PUBLISH_BOMS);
  const close = () => edit();
  return <section className="grid min-w-0 gap-4 rounded-xl border border-border bg-surface p-5 wrap-anywhere">
    <h2 className="text-lg font-semibold">Composición<Help hint={["composition", "Producto resultante"]} /></h2>
    {busy && <p role="status">Procesando composición…</p>}
    {notice && <Alert variant="success" role="status">{notice}</Alert>}
    {error && <Alert variant="error" role="alert">{error}</Alert>}
    {data ? <fieldset disabled={busy} className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-end gap-3">
        {version && <div className="grid gap-1 font-medium"><div><label htmlFor="bom-version">Versión</label><Help hint={["publishing", "Versión"]} /></div>
          <select id="bom-version" disabled={!!editor} className={selectStyle} value={version.id} onChange={e => select(e.target.value)}>
            {data.versions.map(v => <option key={v.id} value={v.id}>Versión {v.version} · {labels[v.status]}</option>)}
          </select>
        </div>}
        {!editor && <>
          {manage && !draft && <Help hint={["publishing", "Crear otra versión"]} />}
          {manage && !draft && <Button onClick={() => edit("header")}>Nuevo borrador</Button>}
          {manage && !draft && version && <Button variant="secondary"
            onClick={() => save({ action: "copy", bomId: version.id })}>Copiar versión {version.version}</Button>}
          {draft && version?.id !== draft.id && <Button variant="secondary" onClick={() => select(draft.id)}>Ver borrador</Button>}
          {editable && <Button variant="secondary" onClick={() => edit("header")}>Editar cabecera</Button>}
          {publish && version && <Help hint={["publishing", "Publicar versión"]} />}
          {publish && version && <Button onClick={() => {
            const previous = active ? " Se archivará la versión vigente " + active.version + "." : "";
            if (window.confirm("¿Publicar la versión " + version.version + "? Quedará fija y no podrás editarla." + previous)) {
              save({ action: "publish", bomId: version.id });
            }
          }}>Publicar versión</Button>}
          <Button variant="ghost" onClick={() => select(version?.id)}>Actualizar</Button>
        </>}
      </div>
      {editor === "header" && <HeaderForm data={data} save={save} close={close} />}
      {!version && !editor && <p className="text-secondary">Este producto aún no tiene composiciones.</p>}
      {version && <>
        <div className="grid gap-1">
          <p className="font-semibold">{labels[version.status]} · Salida: {quantity(version.outputQuantity, version.unit)}</p>
          {version.description && <p>{version.description}</p>}
          {version.status !== "DRAFT" && <p className="text-sm text-secondary">Versión publicada de solo consulta. Las unidades se conservan como se publicaron.</p>}
          {(!data.output.active || version.items.some(i => !i.active)) &&
            <Alert variant="warning">Hay referencias inactivas. Para publicar, el resultado y los componentes deben estar activos.</Alert>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">Componentes directos ({version.items.length})</h3>
          {editable && !editor && <Button size="sm" onClick={() => edit("add")}>Agregar componente</Button>}
        </div>
        {editor && editor !== "header" && <ItemForm productId={productId} version={version}
          line={editor === "add" ? undefined : editor} save={save} close={close} />}
        {!version.items.length && <p className="text-secondary">Se necesita al menos un componente para publicar.</p>}
        <ol className="divide-y divide-border">
          {version.items.map(line => <li key={line.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="font-semibold">{line.sortOrder} · {line.code} · {line.name}{!line.active && " (inactivo)"}</p>
              <p>{quantity(line.quantity, line.unit)}</p>
              {line.notes && <p className="text-sm text-secondary">{line.notes}</p>}
            </div>
            {editable && !editor && <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => edit(line)}>Editar</Button>
              <Button size="sm" variant="ghost" onClick={() => {
                if (window.confirm("¿Retirar " + line.code + " del borrador?")) {
                  save({ action: "remove", bomId: version.id, itemId: line.id });
                }
              }}>Retirar</Button>
            </div>}
          </li>)}
        </ol>
      </>}
    </fieldset> : !busy && <div><Button variant="secondary" onClick={() => select()}>Volver a consultar</Button></div>}
  </section>;
}
