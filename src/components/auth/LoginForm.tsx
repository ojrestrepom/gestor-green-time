"use client";

import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { signInSchema, type SignInInput } from "@/validators/auth.validation";

type LoginStatus = "unavailable" | "ready" | "processing" | { error: string };
type Field = keyof SignInInput;

export function LoginForm({ initialStatus = "unavailable" }: { initialStatus?: LoginStatus }) {
  const [status, setStatus] = useState(initialStatus);
  const [values, setValues] = useState<SignInInput>({ email: "", password: "" });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const processing = status === "processing";
  const unavailable = status === "unavailable";

  function update(field: Field, value: string) {
    setValues({ ...values, [field]: value });
    setErrors({ ...errors, [field]: undefined });
    if (typeof status === "object") setStatus("ready");
  }

  function validate(field?: Field) {
    const result = signInSchema.safeParse(values);
    const messages: Partial<Record<Field, string>> = {};
    if (!result.success) {
      for (const issue of result.error.issues) {
        const key = issue.path[0];
        if (key === "email") messages.email = issue.message;
        if (key === "password") messages.password = "Ingresa una contraseña válida.";
      }
    }
    setErrors(field ? { ...errors, [field]: messages[field] } : messages);
    if (result.success) setValues(result.data);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!unavailable && !processing) validate();
  }

  return (
    <form method="dialog" noValidate onSubmit={handleSubmit} aria-labelledby="login-title">
      <h1 id="login-title" className="text-3xl font-semibold tracking-tight">
        Iniciar sesión
      </h1>
      <p className="mt-2 text-base text-secondary">Ingresa tus credenciales para acceder.</p>

      <div className="mt-7 grid gap-5">
        {typeof status === "object" && (
          <Alert variant="error" role="alert">{status.error}</Alert>
        )}
        <FormField label="Correo electrónico" required error={errors.email}>
          <Input
            name="email"
            type="email"
            autoComplete="username"
            value={values.email}
            onChange={event => update("email", event.target.value)}
            onBlur={() => validate("email")}
            disabled={processing}
          />
        </FormField>
        <FormField label="Contraseña" required error={errors.password}>
          <PasswordInput
            name="password"
            autoComplete="current-password"
            value={values.password}
            onChange={event => update("password", event.target.value)}
            onBlur={() => validate("password")}
            disabled={processing}
          />
        </FormField>
        <Button
          type="submit"
          size="lg"
          className="mt-1 w-full"
          disabled={unavailable}
          loading={processing}
          loadingText="Iniciando sesión…"
          aria-describedby={unavailable ? "login-notice" : undefined}
        >
          Iniciar sesión
        </Button>
      </div>

      {unavailable && (
        <p id="login-notice" className="mt-3 text-center text-sm text-secondary">
          El inicio de sesión aún no está habilitado.
        </p>
      )}
      <p className="mt-7 flex items-center justify-center gap-2 border-t border-border pt-5 text-center text-sm text-secondary">
        <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-primary" />
        Acceso exclusivo para usuarios autorizados
      </p>
    </form>
  );
}
