"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Help } from "@/components/help/Help";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PERMISSIONS as P } from "@/constants/permissions";
import { ancestors, groups, magnitudes, type Group } from "@/constants/catalogs";
import type { CatalogList, CatalogRow } from "@/server/services/catalog.service";
import { requestCatalog, type ListQuery } from "@/services/catalogs.service";
import { CatalogDialog, selectStyle as select, type Selection } from "./CatalogDialog";

export function CatalogDirectory({ group }: { group: Group }) {
  const [warehouse, setWarehouse] = useState<CatalogRow>();
  return <Directory key={warehouse?.id ?? group} group={group} warehouse={warehouse} open={setWarehouse} />;
}

function Directory({ group, warehouse, open }: {
  group: Group; warehouse?: CatalogRow; open: (row?: CatalogRow) => void;
}) {
  const catalog = warehouse ? "locations" : group;
  const initial: ListQuery = { catalog, warehouseId: warehouse?.id, action: "list", search: "", status: "all", page: 1 };
  const [query, setQuery] = useState(initial);
  const [search, setSearch] = useState("");
  const [data, setData] = useState<CatalogList>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<Selection>();
  const [loading, setLoading] = useState(true);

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
        const response = await requestCatalog(query, signal);
        if (signal.aborted) return;
        if (!response.ok) {
          setData(undefined);
          setError(response.message);
        } else if ("items" in response.data) {
          setData(response.data);
          setError("");
        } else throw new Error();
      } catch {
        if (!signal.aborted) {
          setData(undefined);
          setError("No se pudo consultar el catálogo.");
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [query]);

  function refresh(changes: Partial<ListQuery> = {}) {
    setLoading(true);
    setQuery({ ...query, ...changes });
  }


  const page = data?.pagination;
  const nodes = new Map(data?.categories.map(n => [n.id, n]));
  const canEdit = data?.permissions.includes(P.CATALOGS_UPDATE);
  const canStatus = data?.permissions.includes(P.CATALOGS_CHANGE_STATUS);
  const title = warehouse ? "Ubicaciones de " + warehouse.name : groups[group];

  function detail(row: CatalogRow) {
    if (row.magnitude) return [magnitudes[row.magnitude as keyof typeof magnitudes], row.symbol,
      row.allowsFractions ? "Admite fracciones" : "Solo enteros"].join(" · ");
    if (row.kind) return row.kind === "PHYSICAL" ? "Física" : "Virtual";
    if (row.decimalPlaces !== undefined) return row.symbol + " · Decimales: " + row.decimalPlaces + (row.isBase ? " · Moneda base" : "");
    if (row.parentId !== undefined) return ancestors(row.parentId, nodes).map(n => n.name).join(" / ") || "Sin categoría superior";
    if (row.isGeneral) return "Ubicación general";
  }

  return (
    <section className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 wrap-anywhere">
          <Link href="/catalogs" className="text-sm font-medium text-primary hover:underline">Catálogos</Link>
          {warehouse && <button className="ml-2 text-sm font-medium text-primary hover:underline" onClick={() => open()}>/ Bodegas</button>}
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h1>
        </div>
        <Help topic={catalog} />
        {data?.permissions.includes(P.CATALOGS_CREATE) &&
          <Button icon={Plus} disabled={loading} onClick={() => setSelected({ mode: "create" })}>
            {warehouse ? "Nueva ubicación" : catalog === "warehouses" ? "Nueva bodega" : "Nuevo registro"}
          </Button>}
      </div>
      {notice && <Alert role="status" variant="success">{notice}</Alert>}
      <div className="min-w-0 rounded-xl border border-border bg-surface">
        <div className="grid gap-4 border-b border-border p-5 md:grid-cols-[2fr_1fr]">
          <label className="grid min-w-0 gap-2 font-medium">Buscar
            <span className="relative">
              <Search className="absolute top-3 left-3 size-4 text-secondary" aria-hidden="true" />
              <Input type="search" className="pl-10 font-normal" placeholder="Nombre o código"
                maxLength={254} value={search} onChange={event => setSearch(event.target.value)} />
            </span>
          </label>
          <label className="grid min-w-0 gap-2 font-medium">Estado
            <select className={select} value={query.status}
              onChange={e => refresh({ status: e.target.value as ListQuery["status"], page: 1 })}>
              <option value="all">Todos los estados</option>
              <option value="active">Activos</option><option value="inactive">Inactivos</option>
            </select>
          </label>
        </div>
        {loading ? <p className="p-6" role="status">Consultando registros…</p> : error ? (
          <div className="grid gap-3 p-5">
            <Alert role="alert" variant="error">{error}</Alert>
            <Button variant="secondary" onClick={() => refresh()}>Volver a consultar</Button>
          </div>
        ) : data && page && (
          <>
            <table className="w-full table-fixed text-left max-md:block">
              <caption className="sr-only">{title}</caption>
              <thead className="bg-background text-secondary max-md:sr-only">
                <tr><th className="w-2/5 p-4">Nombre y código</th>
                  <th className="w-32 p-4">Estado</th><th className="p-4 text-right">Acciones</th></tr>
              </thead>
              <tbody className="divide-y divide-border max-md:block">
                {data.items.map(row => (
                  <tr key={row.id} className="max-md:grid max-md:gap-3 max-md:p-4">
                    <td className="wrap-anywhere md:px-4 md:py-3">
                      <p className="font-semibold">{row.name}</p>
                      <p className="text-sm text-secondary">{row.code}</p>
                      <p className="mt-1 text-sm text-secondary">{detail(row)}</p>
                    </td>
                    <td className="md:px-4 md:py-3">
                      <span className={row.isActive ? "rounded-full bg-success-soft px-3 py-1 text-xs text-success" :
                        "rounded-full bg-background px-3 py-1 text-xs text-secondary"}>{row.isActive ? "Activo" : "Inactivo"}</span>
                    </td>
                    <td className="md:px-4 md:py-3">
                      <div className="flex flex-wrap gap-2 md:justify-end">
                        {catalog === "warehouses" && <Button size="sm" variant="secondary" onClick={() => open(row)}>Ubicaciones</Button>}
                        {canEdit && <Button size="sm" variant="secondary" onClick={() => setSelected({ mode: "update", row })}>Editar</Button>}
                        {canEdit && row.isBase === false && row.isActive &&
                          <Button size="sm" variant="secondary" onClick={() => setSelected({ mode: "base", row })}>Usar como base</Button>}
                        {canStatus && !row.isBase && <Button size="sm" variant="secondary" onClick={() => setSelected({ mode: "status", row })}>
                          {row.isActive ? "Inactivar" : "Activar"}
                        </Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.items.length && <p className="p-6 text-secondary">No hay registros que coincidan con los filtros.</p>}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4">
              <span>{page.totalItems} {page.totalItems === 1 ? "registro" : "registros"}</span>
              {page.totalPages > 1 && <div className="flex flex-wrap items-center gap-3">
                <Button size="sm" variant="secondary" disabled={page.page <= 1}
                  onClick={() => refresh({ page: page.page - 1 })}>Anterior</Button>
                <span>{page.page} de {page.totalPages || 1}</span>
                <Button size="sm" variant="secondary" disabled={page.page >= page.totalPages}
                  onClick={() => refresh({ page: page.page + 1 })}>Siguiente</Button>
              </div>}
            </div>
          </>
        )}
      </div>
      {selected && data && <CatalogDialog catalog={catalog} warehouseId={warehouse?.id} nodes={nodes}
        selected={selected} onClose={message => {
          setSelected(undefined);
          setNotice(message ?? "");
          if (message) refresh();
        }} />}
    </section>
  );
}
