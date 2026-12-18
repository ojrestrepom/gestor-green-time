"use client";

import { useRef, useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { changePasswordSchema, type ChangePasswordInput } from "@/validators/password.validation";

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
  onLogout: () => void;
  closing?: boolean;
  processing?: boolean;
};

export function ChangePasswordForm({ onLogout, closing, processing }: Props) {
  const current = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLInputElement>(null);
  const confirmation = useRef<HTMLInputElement>(null);
  const touched = useRef(new Set<Field>());
  const [errors, setErrors] = useState<Errors>({});
  const busy = closing || processing;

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
      <Alert>
        La nueva contraseña sustituirá a la temporal. El cambio aún no está habilitado.
      </Alert>
      <form
        aria-labelledby="change-title"
        className="grid gap-4"
        method="dialog"
        noValidate
        onSubmit={event => event.preventDefault()}
        onChange={() => validate()}
      >
        <FormField label="Contraseña actual" required error={errors.currentPassword}>
          <PasswordInput
            ref={current}
            autoComplete="current-password"
            disabled={busy}
            onBlur={() => validate("currentPassword")}
          />
        </FormField>
        <FormField label="Nueva contraseña" required error={errors.newPassword} description="Usa entre 15 y 128 caracteres.">
          <PasswordInput
            ref={next}
            autoComplete="new-password"
            disabled={busy}
            onBlur={() => validate("newPassword")}
          />
        </FormField>
        <FormField label="Confirmar nueva contraseña" required error={errors.confirmation}>
          <PasswordInput
            ref={confirmation}
            autoComplete="new-password"
            disabled={busy}
            onBlur={() => validate("confirmation")}
          />
        </FormField>
        <Button type="button" size="lg" disabled loading={processing} loadingText="Cambiando contraseña…">
          Cambiar contraseña
        </Button>
      </form>
      <Button variant="secondary" size="lg" disabled={processing} loading={closing} loadingText="Cerrando sesión…" onClick={onLogout}>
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
