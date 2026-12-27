"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Download, Package, Plus, Search } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Help } from "@/components/help/Help";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PERMISSIONS as P } from "@/constants/permissions";
import { capabilityKeys, capabilities, type Capability } from "@/constants/products";
import type { ProductView, ProductDetail } from "@/server/services/product.service";
import { downloadProducts, fileUrl, requestProducts } from "@/services/products.service";
import type { ProductCommand, Filters } from "@/validators/product.validation";
import { ProductSections } from "./ProductSections";
import { ProductForm, selectStyle, type Mode } from "./ProductForm";

const initial: Filters = { categoryId: null, status: "all", search: "", capabilities: [] };

function Badges({ row }: { row: Record<Capability, boolean> }) {
  const active = capabilityKeys.filter(k => row[k]);
  return <div className="flex flex-wrap gap-1">
    {active.length ? active.map(k => <span className="rounded-md bg-primary-soft px-2 py-1 text-xs text-primary" key={k}>
      {capabilities[k]}
    </span>) : <span className="text-sm text-secondary">Sin capacidades</span>}
  </div>;
}

function General({ data, edit }: { data: ProductDetail; edit: (mode: Mode) => void }) {
  const { product: row, permissions, categories, units, history } = data;
  const label = (items: ProductView["units"], id: string) => {
    const item = items.find(i => i.id === id);
    return item && item.name + " · " + item.code + (item.active ? "" : " (inactivo)");
  };
  return <article className="grid max-w-4xl gap-5 rounded-xl border border-border bg-surface p-5 wrap-anywhere">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">General</h2>
      <span className="font-medium">{row.isActive ? "Activo" : "Inactivo"}</span>
    </div>
    <dl className="grid gap-5 sm:grid-cols-2">
      <div><dt className="text-sm text-secondary">Código vigente</dt><dd className="font-semibold">{row.currentCode}</dd></div>
      <div><dt className="text-sm text-secondary">Códigos anteriores</dt><dd>{history.join(" · ") || "Ninguno"}</dd></div>
      <div><dt className="text-sm text-secondary">Categoría</dt><dd>{label(categories, row.categoryId)}</dd></div>
      <div><dt className="text-sm text-secondary">Unidad base</dt><dd>{label(units, row.baseUnitId)}</dd></div>
      <div className="sm:col-span-2"><dt className="text-sm text-secondary">Descripción</dt>
        <dd className="whitespace-pre-wrap">{row.description || "Sin descripción"}</dd></div>
      <div className="sm:col-span-2"><dt className="mb-2 text-sm text-secondary">Capacidades operativas</dt>
        <dd><Badges row={row} /></dd></div>
    </dl>
    <div className="flex flex-wrap gap-2">
      {permissions.includes(P.PRODUCTS_UPDATE) && <Button onClick={() => edit("update")}>Editar información</Button>}
      {permissions.includes(P.PRODUCTS_CHANGE_CODE) && <Button variant="secondary" onClick={() => edit("code")}>Cambiar código</Button>}
      {permissions.includes(P.PRODUCTS_CHANGE_STATUS) && <Button variant="secondary" onClick={() => edit("status")}>
        {row.isActive ? "Inactivar" : "Activar"}
      </Button>}
    </div>
  </article>;
}

export function ProductDirectory({ id }: { id?: string }) {
  const router = useRouter();
  const [query, setQuery] = useState({ ...initial, page: 1 });
  const [search, setSearch] = useState("");
  const [data, setData] = useState<ProductView>();
  const [mode, setMode] = useState<Mode>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (search === query.search) return;
    const timer = setTimeout(() => {
      setLoading(true);
      setQuery(previous => ({ ...previous, search, page: 1 }));
    }, 350);
    return () => clearTimeout(timer);
  }, [search, query.search]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const result = await requestProducts(id ? { action: "detail", id } : { action: "list", ...query }, signal);
        if (signal.aborted) return;
        if (result.ok && "permissions" in result.data) {
          setData(result.data);
          setError("");
        } else {
          setData(undefined);
          setError(result.ok ? "Respuesta inesperada." : result.error);
        }
      } catch {
        if (!signal.aborted) {
          setData(undefined);
          setError("No se pudieron consultar los productos.");
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [query, id]);

  function refresh(changes: Partial<typeof query> = {}) {
    setLoading(true);
    setQuery({ ...query, page: 1, ...changes });
  }

  function edit(next?: Mode) {
    setMode(next);
    setError("");
    setNotice("");
  }

  async function save(command: ProductCommand) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await requestProducts(command);
      if (!result.ok) {
        setBusy(false);
        setError(result.error);
        if (result.code === "FORBIDDEN") {
          setMode(undefined);
          refresh();
        }
        return;
      }
      if (!("created" in result.data)) throw new Error();
      if (result.data.created) {
        setBusy(false);
        setMode(undefined);
        router.push("/products/" + result.data.id);
        return;
      }
      setMode(undefined);
      setNotice("Cambios guardados.");
      refresh();
    } catch {
      setMode(undefined);
      setNotice("No se pudo confirmar el resultado. Revisa los datos antes de repetir la operación.");
      refresh();
    }
    setBusy(false);
  }

  async function download() {
    setBusy(true);
    setError("");
    const { search, categoryId, status, capabilities } = query;
    try {
      await downloadProducts({ search, categoryId, status, capabilities });
    } catch {
      setError("No se pudo exportar. Comprueba tu acceso y vuelve a consultar.");
    } finally {
      setBusy(false);
    }
  }

  const pending = loading || search !== query.search;
  return <section className="grid min-w-0 gap-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 wrap-anywhere">
        {id && <Link href="/products" className="text-sm font-medium text-primary hover:underline">Productos</Link>}
        <h1 className="text-2xl font-semibold tracking-tight">{id ? data && "product" in data ? data.product.name : "Ficha de producto" : "Productos"}</h1>
      </div>
      {!id && !mode && data && "items" in data && <div className="flex flex-wrap gap-2">
        <Help topic="products" />
        <Button icon={Download} variant="secondary" onClick={download} loading={busy} disabled={pending || !data.total}>Exportar CSV</Button>
        {data.permissions.includes(P.PRODUCTS_CREATE) &&
          <Button icon={Plus} disabled={pending || busy} onClick={() => edit("create")}>Nuevo producto</Button>}
      </div>}
    </div>
    {notice && <Alert role="status" variant="info">{notice}</Alert>}
    {error && <Alert role="alert" variant="error">{error}</Alert>}
    {mode && data ? <ProductForm data={data} mode={mode} busy={busy} cancel={() => edit()} save={save} /> :
      !data ? loading ? <p role="status">Consultando productos…</p> :
        <div><Button variant="secondary" onClick={() => refresh()}>Volver a consultar</Button></div> :
      "product" in data ? <ProductSections data={data} refresh={() => refresh()}>
        <General data={data} edit={edit} />
      </ProductSections> : (
      <div className="min-w-0 rounded-xl border border-border bg-surface">
        <div className="grid gap-4 border-b border-border p-5 lg:grid-cols-[2fr_1.5fr_1fr]">
          <label className="grid min-w-0 gap-2 font-medium">Buscar
            <span className="relative">
              <Search className="absolute top-3 left-3 size-4 text-secondary" aria-hidden />
              <Input type="search" className="pl-10 font-normal" maxLength={254} placeholder="Nombre, código actual o anterior"
                value={search} onChange={e => setSearch(e.target.value)} />
            </span>
          </label>
          <label className="grid min-w-0 gap-2 font-medium">Categoría
            <select className={selectStyle} value={query.categoryId ?? ""} onChange={e => refresh({ categoryId: e.target.value || null })}>
              <option value="">Todas las categorías</option>
              {data.categories.map(c => <option key={c.id} value={c.id}>{c.name} · {c.code}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-2 font-medium">Estado
            <select className={selectStyle} value={query.status} onChange={e => refresh({ status: e.target.value as Filters["status"] })}>
              <option value="all">Todos</option><option value="active">Activos</option><option value="inactive">Inactivos</option>
            </select>
          </label>
          <fieldset className="lg:col-span-3">
            <legend className="mb-2 text-sm text-secondary">Con todas las capacidades seleccionadas</legend>
            <div className="flex flex-wrap gap-4 text-sm">
              {capabilityKeys.map(k => <label key={k} className="flex items-center gap-2">
                <input type="checkbox" checked={query.capabilities.includes(k)} className="size-4 accent-primary"
                  onChange={e => refresh({ capabilities: e.target.checked ? [...query.capabilities, k] : query.capabilities.filter(v => v !== k) })} />
                {capabilities[k]}
              </label>)}
            </div>
          </fieldset>
        </div>
        {loading ? <p className="p-5" role="status">Consultando productos…</p> : <>
          <table className="w-full table-fixed text-left max-md:block">
            <caption className="sr-only">Referencias de producto</caption>
            <thead className="bg-background text-sm text-secondary max-md:sr-only">
              <tr><th className="p-3">Producto</th><th className="p-3">Categoría y unidad</th>
                <th className="p-3">Capacidades</th><th className="w-24 p-3">Estado</th><th className="w-24 p-3">Acciones</th></tr>
            </thead>
            <tbody className="divide-y divide-border max-md:block">
              {data.items.map(row => <tr key={row.id} className="wrap-anywhere max-md:grid max-md:gap-2 max-md:p-4">
                <td className="md:p-3"><div className="flex items-center gap-3">
                  {row.primaryImageId ? <Image unoptimized width={48} height={48} alt=""
                    className="size-12 shrink-0 rounded-lg object-cover" src={fileUrl(row.id, row.primaryImageId) + "&thumbnail=1"} /> :
                    <Package aria-hidden className="size-12 shrink-0 rounded-lg bg-background p-3 text-secondary" />}
                  <div className="min-w-0"><p className="font-semibold">{row.name}</p><p className="text-sm text-secondary">{row.currentCode}</p>
                  {row.historical && <p className="text-xs text-primary">Anterior: {row.historical}</p>}</div></div></td>
                <td className="text-sm md:p-3">{row.category}<p className="text-secondary">{row.unit}</p></td>
                <td className="md:p-3"><Badges row={row} /></td>
                <td className="text-sm md:p-3">{row.isActive ? "Activo" : "Inactivo"}</td>
                <td className="md:p-3"><Link href={"/products/" + row.id} prefetch={false}
                  className="text-sm font-medium text-primary hover:underline">Ver ficha</Link></td>
              </tr>)}
            </tbody>
          </table>
          {!data.total && <p className="p-5 text-secondary">No hay productos que coincidan con los filtros.</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4">
            <span>{data.total} {data.total === 1 ? "producto" : "productos"}</span>
            {data.pages > 1 && <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" variant="secondary" disabled={data.page <= 1} onClick={() => refresh({ page: data.page - 1 })}>Anterior</Button>
              <span>{data.page} de {data.pages}</span>
              <Button size="sm" variant="secondary" disabled={data.page >= data.pages} onClick={() => refresh({ page: data.page + 1 })}>Siguiente</Button>
            </div>}
          </div>
        </>}
      </div>)}
  </section>;
}
