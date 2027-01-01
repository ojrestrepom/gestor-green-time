"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Help } from "@/components/help/Help";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { PERMISSIONS as P, permissionCatalog, type PermissionCode } from "@/constants/permissions";
import type { RoleList } from "@/server/services/role-admin.service";
import { requestRoles, type RoleMutation, type RoleRow } from "@/services/roles.service";

const modules = { users: "Usuarios", roles: "Roles", permissions: "Permisos", catalogs: "Catálogos", products: "Productos", inventory: "Inventarios" };

type Props = {
  data: RoleList;
  selected: RoleRow | "new" | "catalog";
  onClose: (message?: string) => void;
};

export function RoleDialog({ data, selected, onClose }: Props) {
  const role = typeof selected === "object" ? selected : undefined;
  const catalog = selected === "catalog";
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"view" | "update" | "permissions" | "status" | "create">(
    selected === "new" ? "create" : "view",
  );
  const [codes, setCodes] = useState(role?.permissionCodes ?? []);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const can = (permission: PermissionCode) => data.permissions.includes(permission);
  const editable = role && !role.isSystem && role.permissionCodes.every(can);
  const assign = !!data.catalog && can(P.ROLES_ASSIGN_PERMISSIONS);
  const picking = mode === "permissions" || (mode === "create" && assign);
  const options = catalog || picking ? data.catalog ?? [] : permissionCatalog.filter(p => codes.includes(p.code));

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  function close() {
    if (!busy) onClose(uncertain ? "Consulta el estado actualizado antes de repetir la operación." : undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || uncertain || mode === "view") return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const description = String(form.get("description") ?? "").trim() || null;
    let command: RoleMutation;
    if (mode === "create") {
      command = { action: mode, code: String(form.get("code")), name, description, permissionCodes: codes };
    } else if (role) {
      const roleId = role.id;
      if (mode === "update") command = { action: mode, roleId, name, description };
      else if (mode === "permissions") command = { action: mode, roleId, permissionCodes: codes };
      else command = { action: mode, roleId, active: !role.isActive };
    } else return;
    if (mode === "permissions" && !window.confirm("¿Guardar los permisos seleccionados para todos los usuarios de este rol?")) return;
    if (mode === "create" && codes.length && !window.confirm("¿Crear el rol con los permisos seleccionados?")) return;
    setBusy(true);
    setError("");
    try {
      const response = await requestRoles(command);
      if (!response.ok) setError(response.message);
      else if ("roleId" in response.data) onClose(mode === "create" ? "Rol creado." : "Rol actualizado.");
      else throw new Error();
    } catch {
      setUncertain(true);
      setError("No se pudo confirmar el resultado. Cierra esta ventana para volver a consultar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="role-title" onCancel={event => { event.preventDefault(); close(); }}
      className="m-auto max-h-[90dvh] w-[min(94vw,40rem)] rounded-xl bg-surface p-5 text-inherit shadow-xl backdrop:bg-black/45">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0 wrap-anywhere">
          <h2 id="role-title" className="text-xl font-semibold">{catalog ? "Catálogo de permisos" : role?.name ?? "Nuevo rol"}</h2>
          {role && <p className="text-secondary">{role.code} · {role.isActive ? "Activo" : "Inactivo"}{role.isSystem && " · Protegido"}</p>}
        </div>
        <Help topic="roles" />
        <Button variant="ghost" icon={X} aria-label="Cerrar" disabled={busy} onClick={close} />
      </div>
      <form method="dialog" onSubmit={submit}>
        <fieldset className="grid min-w-0 gap-4" disabled={busy || uncertain}>
          {mode === "view" && role && (
            <>
              {role.description && <p className="wrap-anywhere">{role.description}</p>}
              {editable && <div className="flex flex-wrap gap-2">
                {can(P.ROLES_UPDATE) && <Button variant="secondary" onClick={() => setMode("update")}>Editar datos</Button>}
                {assign && <Button variant="secondary" onClick={() => setMode("permissions")}>Modificar permisos</Button>}
                {can(P.ROLES_CHANGE_STATUS) && <Button variant="secondary" onClick={() => setMode("status")}>
                  {role.isActive ? "Desactivar" : "Activar"}
                </Button>}
              </div>}
            </>
          )}
          {mode === "create" && <FormField hint={["roles", "Código del rol"]} label="Código" required description="Usa letras sin tilde, números y guion bajo. Comienza con una letra. El código será permanente.">
            <Input name="code" required maxLength={64} pattern="[A-Za-z][A-Za-z0-9_]*" className="uppercase" />
          </FormField>}
          {(mode === "create" || mode === "update") && <>
            <FormField label="Nombre" required><Input name="name" defaultValue={role?.name} required maxLength={100} /></FormField>
            <FormField label="Descripción"><Input name="description" defaultValue={role?.description ?? ""} maxLength={500} /></FormField>
          </>}
          {mode === "status" && <Alert variant="warning">
            ¿Confirmas que deseas {role?.isActive ? "desactivar" : "activar"} este rol? El cambio afecta a todos los usuarios que lo tienen asignado.
          </Alert>}
          {(mode === "view" || picking) && <>
            {!catalog && <h3 className="font-semibold">Permisos asignados ({codes.length})<Help hint={["roles", "Permisos asignados"]} /></h3>}
            {Object.entries(modules).map(([key, label]) => {
              const group = options.filter(item => item.module === key);
              return group.length > 0 && <fieldset key={key} className="grid gap-3 rounded-lg border border-border p-4">
                <legend className="px-1 font-semibold text-primary">{label}</legend>
                {group.map(({ code, name, description }) => (
                  <label key={code} className="flex items-start gap-3">
                    {picking && <input className="mt-1 size-4 shrink-0 accent-primary" type="checkbox" disabled={!can(code)}
                      checked={codes.includes(code)} onChange={event => setCodes(event.target.checked
                        ? [...codes, code] : codes.filter(item => item !== code))} />}
                    <span><strong className="font-medium">{name}</strong>
                      <span className="block text-sm text-secondary">{description}</span>
                    </span>
                  </label>
                ))}
              </fieldset>;
            })}
          </>}
        </fieldset>
        {error && <Alert variant="error" role="alert" className="mt-4">{error}</Alert>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={close}>{mode === "view" || uncertain ? "Cerrar" : "Cancelar"}</Button>
          {mode !== "view" && !uncertain && <Button type="submit" loading={busy} loadingText="Guardando…"
            variant={mode === "status" && role?.isActive ? "danger" : "primary"}>
            {mode === "status" ? "Confirmar cambio" : mode === "create" ? "Crear rol" : "Guardar cambios"}
          </Button>}
        </div>
      </form>
    </dialog>
  );
}
