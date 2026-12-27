"use client";

import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Help } from "@/components/help/Help";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PERMISSIONS as P } from "@/constants/permissions";
import type { RoleList } from "@/server/services/role-admin.service";
import { requestRoles, type ListQuery, type RoleRow } from "@/services/roles.service";
import { RoleDialog } from "./RoleDialog";

const initial: ListQuery = { action: "list", search: "", status: "all", page: 1 };
const select = "min-h-10 w-full rounded-lg border border-muted-foreground bg-surface px-3 text-sm";

export function RoleDirectory() {
  const [query, setQuery] = useState(initial);
  const [search, setSearch] = useState("");
  const [data, setData] = useState<RoleList>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<RoleRow | "new" | "catalog">();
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
        const response = await requestRoles(query, signal);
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
          setError("No se pudo consultar el listado de roles.");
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

  const canCreate = data?.permissions.includes(P.ROLES_CREATE);
  const page = data?.pagination;
  return (
    <section className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Roles</h1>
          <Help topic="roles" />
          <p className="mt-1 text-secondary">Consulta los roles y administra sus permisos de acceso.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {data?.catalog && <Button variant="secondary" disabled={loading} onClick={() => setSelected("catalog")}>Catálogo de permisos</Button>}
          {canCreate && <Button icon={Plus} disabled={loading} onClick={() => { setNotice(""); setSelected("new"); }}>Nuevo rol</Button>}
        </div>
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
        {loading ? <p className="p-6" role="status">Consultando roles…</p> : error ? (
          <div className="grid gap-3 p-5">
            <Alert role="alert" variant="error">{error}</Alert>
            <Button variant="secondary" onClick={() => refresh()}>Volver a consultar</Button>
          </div>
        ) : data && page && (
          <>
            <table className="w-full table-fixed text-left max-md:block">
              <caption className="sr-only">Roles y permisos</caption>
              <thead className="bg-background text-secondary max-md:sr-only">
                <tr>
                  <th className="w-2/5 p-4">Rol</th><th className="p-4">Estado</th>
                  <th className="p-4">Permisos</th><th className="p-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border max-md:block">
                {data.items.map(role => (
                  <tr key={role.id} className="max-md:grid max-md:gap-3 max-md:p-5">
                    <td className="wrap-anywhere md:p-4">
                      <p className="font-semibold">{role.name}</p>
                      <p className="text-sm text-secondary">{role.code}{role.isSystem && " · Protegido"}</p>
                    </td>
                    <td className="md:p-4">
                      <span className={`rounded-full px-3 py-1 text-xs font-medium ${role.isActive ? "bg-success-soft text-success" : "bg-background text-secondary"}`}>
                        {role.isActive ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td className="md:p-4">{role.permissionCodes.length}<span className="md:hidden"> permisos</span></td>
                    <td className="md:p-4 md:text-right">
                      <Button size="sm" variant="secondary" onClick={() => { setNotice(""); setSelected(role); }}>
                        Ver rol
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.items.length && <p className="p-6 text-secondary">No hay roles que coincidan con los filtros.</p>}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4">
              <span>{page.totalItems} {page.totalItems === 1 ? "rol" : "roles"}</span>
              <div className="flex flex-wrap items-center gap-3">
                <Button size="sm" variant="secondary" disabled={page.page <= 1}
                  onClick={() => refresh({ page: page.page - 1 })}>Anterior</Button>
                <span>{page.page} de {page.totalPages || 1}</span>
                <Button size="sm" variant="secondary" disabled={page.page >= page.totalPages}
                  onClick={() => refresh({ page: page.page + 1 })}>Siguiente</Button>
              </div>
            </div>
          </>
        )}
      </div>
      {selected && data && (
        <RoleDialog data={data} selected={selected}
          onClose={message => {
            setSelected(undefined);
            if (message) {
              setNotice(message);
              refresh();
            }
          }} />
      )}
    </section>
  );
}
