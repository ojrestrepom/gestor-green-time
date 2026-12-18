import { LoaderCircle, ShieldCheck } from "lucide-react";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";

import type { AuthFailure } from "@/services/auth.service";
import type { ChangeHandler } from "./login-flow";

export type SessionState =
  | { status: "checking" }
  | { status: "recovery"; message: string; change?: boolean }
  | { status: "AUTHENTICATED"; closing?: boolean }
  | { status: "PASSWORD_CHANGE_REQUIRED"; closing?: boolean; operation?: "CHANGING_PASSWORD"; failure?: AuthFailure; unconfirmed?: boolean };

type Props = { onChangePassword: ChangeHandler; state: SessionState; onCheck: () => void; onLogout: () => void };

const heading = "text-3xl font-semibold tracking-tight focus:outline-none focus:shadow-none";

export function SessionStatus({ onChangePassword, state, onCheck, onLogout }: Props) {
  if (state.status === "checking") {
    return (
      <section role="status" className="grid gap-3">
        <LoaderCircle aria-hidden="true" className="size-9 text-primary motion-safe:animate-spin" />
        <h1 className={heading}>Verificando sesión</h1>
        <p className="text-base text-secondary">Estamos comprobando tu estado de acceso.</p>
        <noscript>Activa JavaScript para comprobar tu sesión e iniciar sesión.</noscript>
      </section>
    );
  }

  if (state.status === "recovery") {
    return (
      <section className="grid gap-5">
        <h1 tabIndex={-1} className={heading}>{state.change ? "No se pudo confirmar el cambio" : "No se pudo verificar la sesión"}</h1>
        <Alert variant="error" role="alert">{state.message}</Alert>
        <Button size="lg" onClick={onCheck}>Volver a consultar</Button>
      </section>
    );
  }

  if (state.status === "PASSWORD_CHANGE_REQUIRED") {
    return (
      <ChangePasswordForm
        onChangePassword={onChangePassword}
        processing={state.operation === "CHANGING_PASSWORD"}
        failure={state.failure}
        unconfirmed={state.unconfirmed}
        closing={state.closing}
        onLogout={onLogout}
      />
    );
  }

  return (
    <section className="grid gap-4">
      <ShieldCheck aria-hidden="true" className="size-10 text-primary" />
      <h1 tabIndex={-1} className={heading}>
        Sesión iniciada
      </h1>
      <p className="text-base text-secondary">
        Tu identidad ha sido verificada correctamente.
      </p>
      <Alert>El espacio de trabajo se encuentra en desarrollo.</Alert>
      <Button size="lg" loading={state.closing} loadingText="Cerrando sesión…" onClick={onLogout}>
        Cerrar sesión
      </Button>
      <span className="sr-only" role="status">{state.closing && "Cerrando sesión…"}</span>
    </section>
  );
}
