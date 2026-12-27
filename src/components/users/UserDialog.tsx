"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Help } from "@/components/help/Help";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { PERMISSIONS as P } from "@/constants/permissions";
import { userCommandSchema } from "@/validators/user.validation";
import type { UserList } from "@/server/services/user-admin.service";
import { requestUsers, type UserMutation, type UserRow } from "@/services/users.service";

type Props = { data: UserList; user?: UserRow; onClose: (message?: string) => void };
type Action = UserMutation["action"];

export function UserDialog({ data, user, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const secret = useRef<HTMLElement>(null);
  const sending = useRef(false);
  const [action, setAction] = useState<Action | "details">(user ? "details" : "create");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [expires, setExpires] = useState("");
  const self = user?.id === data.actorId;
  const actions = {
    create: "Crear usuario",
    update: "Editar perfil",
    roles: "Modificar roles",
    status: user?.isActive ? "Desactivar usuario" : "Activar usuario",
    reset: "Restablecer contraseña",
    revoke: "Revocar sesiones",
  };

  useEffect(() => {
    const modal = dialog.current!;
    const output = secret.current!;
    modal.showModal();
    const erase = () => { output.textContent = ""; };
    window.addEventListener("pagehide", erase);
    return () => {
      erase();
      modal.close();
      window.removeEventListener("pagehide", erase);
    };
  }, []);

  function close() {
    if (sending.current) return;
    if (secret.current) secret.current.textContent = "";
    if (uncertain) window.location.reload();
    else onClose(expires ? "Operación confirmada." : undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || expires || uncertain || action === "details") return;
    const fields = new FormData(event.currentTarget);
    const roleIds = fields.getAll("roleIds");
    const input = {
      firstName: fields.get("firstName"), lastName: fields.get("lastName"),
      email: fields.get("email"), phone: fields.get("phone") || undefined,
      jobTitle: fields.get("jobTitle") || undefined,
    };
    const target = { action, userId: user?.id };
    const parsed = userCommandSchema.safeParse(
      action === "create" ? { action, input: { ...input, roleIds } } :
      action === "update" ? { ...target, input } :
      action === "roles" ? { ...target, roleIds } :
      action === "status" ? { ...target, active: !user?.isActive } : target,
    );
    if (!parsed.success) {
      setError(action === "create" && !roleIds.length ? "Selecciona al menos un rol." :
        parsed.error.issues[0].message);
      return;
    }
    const command = parsed.data;
    if (command.action === "list") return;
    if (!window.confirm(`¿Confirmas la operación «${actions[action]}» para ${user?.email ?? input.email}?`)) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await requestUsers(command);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      const value = result.data;
      if (!("userId" in value) || !value.userId || (user && value.userId !== user.id)) throw new Error();
      if (action === "create" || action === "reset") {
        if (!secret.current || !value.temporaryPassword || !value.temporaryPasswordExpiresAt) throw new Error();
        secret.current.textContent = value.temporaryPassword;
        setExpires(new Date(value.temporaryPasswordExpiresAt).toLocaleString("es-CO"));
      } else if (self) {
        window.location.reload();
      } else {
        onClose("Operación confirmada.");
      }
    } catch {
      setUncertain(true);
      setError("No se pudo confirmar la operación. Consulta el estado antes de repetirla. Si se perdió una contraseña temporal, solicita una nueva emisión controlada.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const options: [Action, boolean][] = [
    ["update", data.permissions.includes(P.USERS_UPDATE)],
    ["roles", data.permissions.includes(P.USERS_ASSIGN_ROLES)],
    ["status", data.permissions.includes(P.USERS_CHANGE_STATUS)],
    ["reset", !!user?.isActive && !self && data.permissions.includes(P.USERS_RESET_PASSWORD)],
    ["revoke", !!user?.isActive && data.permissions.includes(P.USERS_REVOKE_SESSIONS)],
  ];
  const title = expires ? "Contraseña temporal" : action === "details" ? "Gestionar usuario" :
    action === "create" ? "Nuevo usuario" : actions[action];

  return (
    <dialog ref={dialog} aria-labelledby="user-title" onCancel={event => { event.preventDefault(); close(); }}
      className="m-auto max-h-[90dvh] w-[32rem] max-w-[94vw] rounded-xl bg-surface p-6 text-foreground shadow-xl backdrop:bg-foreground/40">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 id="user-title" className="text-xl font-semibold">{title}</h2>
        <Help topic={expires || action === "reset" || action === "revoke" ? "sessions" : "users"} />
        <Button variant="ghost" icon={X} aria-label="Cerrar" disabled={busy} onClick={close} />
      </div>
      {user && <div className="mb-4 wrap-anywhere">
        <p className="font-medium">{user.firstName} {user.lastName}</p>
        <p className="text-secondary">{user.email}</p>
      </div>}
      <div hidden={!expires} className="space-y-4">
        <Alert variant="success" role="status">Operación confirmada. Entrega esta contraseña por un canal seguro. No podrás volver a consultarla.</Alert>
        <code ref={secret} className="block select-all rounded-lg bg-background p-4 font-mono text-lg wrap-anywhere" />
        <p>Vence el {expires} (hora local).</p>
        <Button onClick={close}>Finalizar</Button>
      </div>
      {error && <Alert className="mb-4" variant="error" role="alert">{error}</Alert>}
      {uncertain ? <Button onClick={close}>Volver a consultar</Button> :
        !expires && (action === "details" ? (
          <div className="grid gap-3">
            <p>{user?.jobTitle || "Sin cargo"} · {user?.phone || "Sin teléfono"}</p>
            <p>Roles: {data.roles.filter(r => user?.roleIds.includes(r.id)).map(r =>
              r.active ? r.name : r.name + " (inactivo)").join(", ") || "Sin roles"}</p>
            {options.filter(([, visible]) => visible).map(([key]) => (
              <Button key={key} variant="secondary" onClick={() => setAction(key)}>{actions[key]}</Button>
            ))}
          </div>
        ) : (
          <form method="dialog" onSubmit={submit}>
            <fieldset disabled={busy} className="grid min-w-0 gap-4">
              {(action === "create" || action === "update") && (
                <>
                  <FormField label="Nombres" required><Input name="firstName" defaultValue={user?.firstName} maxLength={100} /></FormField>
                  <FormField label="Apellidos" required><Input name="lastName" defaultValue={user?.lastName} maxLength={100} /></FormField>
                  <FormField hint={["users", "Correo electrónico"]} label="Correo electrónico" required>
                    <Input name="email" type="email" defaultValue={user?.email} maxLength={254} />
                  </FormField>
                  <FormField label="Teléfono"><Input name="phone" type="tel" defaultValue={user?.phone ?? ""} maxLength={30} /></FormField>
                  <FormField label="Cargo"><Input name="jobTitle" defaultValue={user?.jobTitle ?? ""} maxLength={100} /></FormField>
                </>
              )}
              {(action === "create" || action === "roles") && (
                <fieldset className="grid gap-2">
                  <legend className="mb-2 font-semibold">{action === "create" ? "Roles (mínimo uno)" : "Roles asignados"}<Help hint={["users", "Roles asignados"]} /></legend>
                  {data.roles.filter(r => r.active || user?.roleIds.includes(r.id)).map(role => (
                    <label key={role.id} className="flex items-center gap-2 py-1">
                      <input type="checkbox" name="roleIds" value={role.id} className="size-4 accent-primary"
                        defaultChecked={user?.roleIds.includes(role.id)} />
                      {role.name}{!role.active && " (inactivo)"}
                    </label>
                  ))}
                </fieldset>
              )}
              {action === "reset" && <>
                <Alert variant="warning">Se sustituirá la contraseña y se cerrarán todas las sesiones.</Alert>
                <label><input type="checkbox" required /> Verifiqué la identidad del solicitante.</label><Help hint={["sessions", "Restablecer contraseña"]} />
              </>}
              {(action === "revoke" || (action === "status" && user?.isActive)) &&
                <Alert variant="warning">Se cerrarán todas las sesiones de esta cuenta.</Alert>}
              {action === "status" && !user?.isActive && <p>Se habilitará el acceso con los roles asignados.</p>}
              <div className="mt-2 flex flex-wrap justify-end gap-3">
                <Button variant="secondary" onClick={close}>Cancelar</Button>
                <Button type="submit" loading={busy} loadingText="Guardando…"
                  variant={action === "revoke" || action === "reset" || (action === "status" && user?.isActive) ? "danger" : "primary"}>
                  {action === "update" || action === "roles" ? "Guardar cambios" : actions[action]}
                </Button>
              </div>
            </fieldset>
          </form>
        ))}
    </dialog>
  );
}
