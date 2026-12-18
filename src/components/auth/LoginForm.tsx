"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { PasswordInput } from "@/components/ui/PasswordInput";
import type { AuthFailure, LoginErrors } from "@/services/auth.service";
import { signInSchema, type SignInInput } from "@/validators/auth.validation";

import type { LoginNotice } from "./login-flow";

type Props = {
  notice?: LoginNotice;
  denied: boolean;
  processing?: boolean;
  failure?: AuthFailure;
  onLogin: (input: SignInInput, clear: () => void) => void;
};

export function LoginForm({ notice, denied, processing, failure, onLogin }: Props) {
  const email = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<LoginErrors>({});
  const [dismissed, setDismissed] = useState<AuthFailure>();
  const [revision, setRevision] = useState(0);
  const current = failure !== dismissed ? failure : undefined;
  const fields = current?.fields ?? errors;
  const message = denied ? "Acceso no permitido." : current?.message;

  useEffect(() => {
    if (failure) {
      const target = failure.fields?.email ? email : password;
      target.current?.focus();
    }
  }, [failure]);

  function edit(field: keyof SignInInput) {
    setDismissed(failure);
    setErrors({ ...fields, [field]: undefined });
  }

  function validateField(field: keyof SignInInput, value: string) {
    const result = signInSchema.shape[field].safeParse(value);
    if (!result.success) {
      const message = field === "email" ? result.error.issues[0].message : "Ingresa una contraseña válida.";
      setErrors(previous => ({ ...previous, [field]: message }));
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (processing || !email.current || !password.current) return;
    const result = signInSchema.safeParse({
      email: email.current.value,
      password: password.current.value,
    });
    setDismissed(failure);
    if (!result.success) {
      const issues: LoginErrors = {};
      for (const issue of result.error.issues) {
        if (issue.path[0] === "email") issues.email = issue.message;
        if (issue.path[0] === "password") issues.password = "Ingresa una contraseña válida.";
      }
      setErrors(issues);
      (issues.email ? email : password).current?.focus();
      return;
    }
    setErrors({});
    const control = password.current;
    onLogin(result.data, () => {
      control.value = "";
      setRevision(value => value + 1);
    });
  }

  return (
    <form method="dialog" noValidate onSubmit={handleSubmit} aria-labelledby="login-title">
      <h1 id="login-title" tabIndex={-1} className="text-3xl font-semibold tracking-tight focus:outline-none focus:shadow-none">
        Iniciar sesión
      </h1>
      <p className="mt-2 text-base text-secondary">Ingresa tus credenciales para acceder.</p>

      <div className="mt-7 grid gap-5">
        {notice === "changed" && (
          <Alert variant="success" role="status" title="Contraseña actualizada">
            Tu contraseña se cambió correctamente. Inicia sesión con tu nueva contraseña
          </Alert>
        )}
        {notice && notice !== "changed" && (
          <Alert role="status">{notice === "expired"
            ? "Tu sesión ya no es válida. Inicia sesión nuevamente."
            : "No fue posible confirmar el cambio de contraseña. Inicia sesión nuevamente para continuar."}</Alert>
        )}
        {message && !fields.email && !fields.password && (
          <Alert variant="error" role="alert">{message}</Alert>
        )}
        <FormField label="Correo electrónico" required error={fields.email}>
          <Input
            ref={email}
            name="email"
            type="email"
            autoComplete="username"
            onChange={() => edit("email")}
            onBlur={event => validateField("email", event.target.value)}
            disabled={processing}
          />
        </FormField>
        <FormField label="Contraseña" required error={fields.password}>
          <PasswordInput
            key={revision}
            ref={password}
            name="password"
            autoComplete="current-password"
            onChange={() => edit("password")}
            onBlur={event => validateField("password", event.target.value)}
            disabled={processing}
          />
        </FormField>
        <Button type="submit" size="lg" className="mt-1 w-full" loading={processing} loadingText="Iniciando sesión…">
          Iniciar sesión
        </Button>
        <span className="sr-only" role="status">{processing && "Iniciando sesión…"}</span>
      </div>

      <p className="mt-7 flex items-center justify-center gap-2 border-t border-border pt-5 text-center text-sm text-secondary">
        <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-primary" />
        Acceso exclusivo para usuarios autorizados
      </p>
    </form>
  );
}
