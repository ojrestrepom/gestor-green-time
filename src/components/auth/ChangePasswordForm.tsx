"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { administration } from "@/content/help/administration";
import { FormField } from "@/components/ui/FormField";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { changePasswordSchema, type ChangePasswordInput } from "@/validators/password.validation";

import type { AuthFailure } from "@/services/auth.service";
import type { ChangeHandler } from "./login-flow";

type Field = keyof ChangePasswordInput | "confirmation";
type Errors = Partial<Record<Field, string>>;

export function validatePasswordChange(input: ChangePasswordInput, confirmation: string) {
  const errors: Errors = {};
  const result = changePasswordSchema.safeParse(input);
  if (!result.success) {
    for (const issue of result.error.issues) {
      if (issue.path[0] === "currentPassword") errors.currentPassword = "Ingresa una contraseña actual válida.";
      if (issue.path[0] === "newPassword") errors.newPassword = issue.message;
    }
  } else if (input.currentPassword === input.newPassword) {
    errors.newPassword = "Elige una contraseña distinta de la actual.";
  }

  if (!confirmation) errors.confirmation = "Confirma la nueva contraseña.";
  else if (confirmation !== input.newPassword) errors.confirmation = "Las contraseñas no coinciden.";
  return errors;
}

type Props = {
  onChangePassword: ChangeHandler;
  failure?: AuthFailure;
  unconfirmed?: boolean;
  onLogout: () => void;
  closing?: boolean;
  processing?: boolean;
};

export function ChangePasswordForm({
  onChangePassword, onLogout, closing, processing, failure, unconfirmed,
}: Props) {
  const current = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLInputElement>(null);
  const confirmation = useRef<HTMLInputElement>(null);
  const touched = useRef(new Set<Field>());
  const [errors, setErrors] = useState<Errors>({});
  const [revision, setRevision] = useState({ current: 0, next: 0 });
  const [dismissed, setDismissed] = useState<AuthFailure>();
  const [elapsed, setElapsed] = useState<number>();
  const retryAt = failure?.retryAt;
  const waiting = retryAt !== undefined && elapsed !== retryAt;
  const rejection = waiting || failure !== dismissed ? failure : undefined;
  const busy = closing || processing;

  useEffect(() => {
    if (!retryAt) return;
    let timer: ReturnType<typeof setTimeout>;
    function schedule(deadline: number) {
      const remaining = deadline - Date.now();
      timer = setTimeout(() => {
        if (Date.now() >= deadline) setElapsed(deadline);
        else schedule(deadline);
      }, Math.min(remaining, 2_147_483_647));
    }
    schedule(retryAt);
    return () => clearTimeout(timer);
  }, [retryAt]);

  useEffect(() => {
    if (!failure) return;
    (failure.passwordField === "newPassword" ? next : current).current?.focus();
  }, [failure]);

  function clear(scope: "current" | "all") {
    if (current.current) current.current.value = "";
    touched.current.delete("currentPassword");
    if (scope === "all") {
      if (next.current) next.current.value = "";
      if (confirmation.current) confirmation.current.value = "";
      touched.current.clear();
    }
    setRevision(previous => ({
      current: previous.current + 1,
      next: previous.next + (scope === "all" ? 1 : 0),
    }));
    setErrors({});
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || waiting || !current.current || !next.current || !confirmation.current) return;
    const input = { currentPassword: current.current.value, newPassword: next.current.value };
    const issues = validatePasswordChange(input, confirmation.current.value);
    touched.current = new Set(["currentPassword", "newPassword", "confirmation"]);
    setDismissed(failure);
    setErrors(issues);
    if (issues.currentPassword) current.current.focus();
    else if (issues.newPassword) next.current.focus();
    else if (issues.confirmation) confirmation.current.focus();
    else onChangePassword(input, clear);
  }

  function validate(field?: Field) {
    if (field) touched.current.add(field);
    if (!current.current || !next.current || !confirmation.current) return;
    const issues = validatePasswordChange({
      currentPassword: current.current.value,
      newPassword: next.current.value,
    }, confirmation.current.value);
    const visible: Errors = {};
    for (const key of touched.current) {
      if (issues[key]) visible[key] = issues[key];
    }
    setErrors(visible);
  }

  return (
    <section className="grid gap-4">
      <div>
        <KeyRound aria-hidden="true" className="mb-3 size-9 text-primary" />
        <h1 id="change-title" tabIndex={-1} className="text-3xl font-semibold tracking-tight focus:outline-none focus:shadow-none">
          Establece tu contraseña
        </h1>
        <p className="mt-2 text-base text-secondary">
          Debes establecer una contraseña definitiva antes de acceder al sistema.
        </p>
      </div>
      {rejection && !rejection.passwordField ? (
        <Alert variant="error" role="alert">{rejection.message}</Alert>
      ) : (
        <Alert>{unconfirmed
          ? "No fue posible confirmar el cambio de contraseña. Tu sesión sigue restringida."
          : "La nueva contraseña sustituirá a la temporal. Después deberás iniciar sesión de nuevo."}</Alert>
      )}
      <form
        aria-labelledby="change-title"
        className="grid gap-4"
        method="dialog"
        noValidate
        onSubmit={submit}
        onChange={() => {
          setDismissed(failure);
          validate();
        }}
      >
        <FormField label="Contraseña actual" description={administration.sessions.sections["Contraseña actual"]} required error={rejection?.passwordField === "currentPassword" ? rejection.message : errors.currentPassword}>
          <PasswordInput
            key={revision.current}
            name="currentPassword"
            ref={current}
            autoComplete="current-password"
            disabled={busy}
            onBlur={() => validate("currentPassword")}
          />
        </FormField>
        <FormField label="Nueva contraseña" required error={rejection?.passwordField === "newPassword" ? rejection.message : errors.newPassword} description={administration.sessions.sections["Nueva contraseña"]}>
          <PasswordInput
            key={revision.next}
            name="newPassword"
            ref={next}
            autoComplete="new-password"
            disabled={busy}
            onBlur={() => validate("newPassword")}
          />
        </FormField>
        <FormField label="Confirmar nueva contraseña" required error={errors.confirmation}>
          <PasswordInput
            key={revision.next}
            ref={confirmation}
            autoComplete="new-password"
            disabled={busy}
            onBlur={() => validate("confirmation")}
          />
        </FormField>
        <Button type="submit" size="lg" disabled={closing || waiting} loading={processing} loadingText="Cambiando contraseña…">
          Cambiar contraseña
        </Button>
      </form>
      <Button variant="secondary" size="lg" disabled={processing} loading={closing} loadingText="Cerrando sesión…" onClick={() => {
        clear("all");
        onLogout();
      }}>
        Cerrar sesión
      </Button>
      <span className="sr-only" role="status">
        {closing ? "Cerrando sesión…" : processing && "Cambiando contraseña…"}
      </span>
      <p className="flex items-center justify-center gap-2 border-t border-border pt-4 text-center text-sm text-secondary">
        <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-primary" />
        Acceso exclusivo para usuarios autorizados
      </p>
    </section>
  );
}
