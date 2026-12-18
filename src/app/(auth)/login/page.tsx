import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginAccess } from "@/components/auth/LoginAccess";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <AuthShell>
      <LoginAccess />
    </AuthShell>
  );
}
