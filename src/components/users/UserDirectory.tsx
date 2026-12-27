"use client";

import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Help } from "@/components/help/Help";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PERMISSIONS as P } from "@/constants/permissions";
import type { UserList } from "@/server/services/user-admin.service";
import { requestUsers, type ListQuery, type UserRow } from "@/services/users.service";
import { UserDialog } from "./UserDialog";

const initial: ListQuery = { action: "list", search: "", status: "all", roleId: null, page: 1 };
const select = "min-h-10 w-full rounded-lg border border-muted-foreground bg-surface px-3 text-sm";

export function UserDirectory() {
  const [query, setQuery] = useState(initial);
  const [search, setSearch] = useState("");
  const [data, setData] = useState<UserList>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<UserRow | "new">();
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
        const response = await requestUsers(query, signal);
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
          setError("No se pudo consultar el listado de usuarios.");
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

  const canCreate = data?.permissions.includes(P.USERS_CREATE) && data.permissions.includes(P.USERS_ASSIGN_ROLES);
  const page = data?.pagination;
  return (
    <section className="grid min-w-0 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Usuarios</h1>
          <Help topic="users" />
          <p className="mt-1 text-secondary">Consulta las cuentas, sus roles y su estado de acceso.</p>
        </div>
        {canCreate && <Button icon={Plus} disabled={loading} onClick={() => { setNotice(""); setSelected("new"); }}>Nuevo usuario</Button>}
      </div>
      {notice && <Alert role="status" variant="success">{notice}</Alert>}
      <div className="min-w-0 rounded-xl border border-border bg-surface">
        <div className="grid gap-4 border-b border-border p-5 md:grid-cols-[2fr_1fr_1fr]">
          <label className="grid min-w-0 gap-2 font-medium">Buscar
            <span className="relative">
              <Search className="absolute top-3 left-3 size-4 text-secondary" aria-hidden="true" />
              <Input type="search" className="pl-10 font-normal" placeholder="Nombre o correo electrónico"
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
          <label className="grid min-w-0 gap-2 font-medium">Rol
            <select className={select} value={query.roleId ?? ""}
              onChange={e => refresh({ roleId: e.target.value || null, page: 1 })}>
              <option value="">Todos los roles</option>
              {data?.roles.map(role => <option key={role.id} value={role.id}>{role.name}{!role.active && " (inactivo)"}</option>)}
            </select>
          </label>
        </div>
        {loading ? <p className="p-6" role="status">Consultando usuarios…</p> : error ? (
          <div className="grid gap-3 p-5">
            <Alert role="alert" variant="error">{error}</Alert>
            <Button variant="secondary" onClick={() => refresh()}>Volver a consultar</Button>
          </div>
        ) : data && page && (
          <>
            <table className="w-full table-fixed text-left max-md:block">
              <caption className="sr-only">Cuentas de usuario</caption>
              <thead className="bg-background text-secondary max-md:sr-only">
                <tr>
                  <th className="w-2/5 p-4">Usuario</th><th className="p-4">Estado</th>
                  <th className="p-4">Roles</th><th className="p-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border max-md:block">
                {data.items.map(user => (
                  <tr key={user.id} className="max-md:grid max-md:gap-3 max-md:p-5">
                    <td className="md:p-4">
                      <p className="font-semibold">{user.firstName} {user.lastName}</p>
                      <p className="text-secondary">{user.email}</p>
                    </td>
                    <td className="md:p-4">
                      <span className={`rounded-full px-3 py-1 text-xs font-medium ${user.isActive ? "bg-success-soft text-success" : "bg-background text-secondary"}`}>
                        {user.isActive ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td className="md:p-4">
                      <span className="md:sr-only">Roles: </span>
                      {data.roles.filter(r => user.roleIds.includes(r.id)).map(r =>
                        r.active ? r.name : r.name + " (inactivo)").join(", ") || "Sin roles"}
                    </td>
                    <td className="md:p-4 md:text-right">
                      <Button variant="secondary" size="sm" aria-label={`Gestionar ${user.email}`}
                        onClick={() => { setSelected(user); setNotice(""); }}>Gestionar</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.items.length && <p className="p-6 text-secondary">No hay usuarios que coincidan con los filtros.</p>}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-4">
              <span>{page.totalItems} {page.totalItems === 1 ? "usuario" : "usuarios"}</span>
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
        <UserDialog data={data} user={selected === "new" ? undefined : selected}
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
