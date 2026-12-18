import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { CalendarDays } from "lucide-react";
import { PrivateLayout } from "@/components/layout/PrivateLayout";
import { Alert } from "@/components/ui/Alert";
import { BRANDING } from "@/constants/branding";
import { sessionProfile } from "@/server/auth/auth";
import { createAuthLimiter } from "@/server/auth/rate-limit";
import { db } from "@/server/db";

export const metadata = { title: "Inicio" };

export default function HomePage() {
  return (
    <Suspense fallback={<p role="status" className="m-auto p-6">Verificando sesión…</p>}>
      <Workspace />
    </Suspense>
  );
}

async function Workspace() {
  const requestHeaders = await headers();
  let profile;
  try {
    await createAuthLimiter(db, process.env, "session").beforeRequest();
    profile = await sessionProfile(new Headers(requestHeaders));
  } catch (error) {
    unstable_rethrow(error);
    return (
      <main className="m-auto grid max-w-md gap-4 p-6">
        <Alert variant="error" role="alert">No se pudo verificar la sesión.</Alert>
        <a href="/home" className="font-medium text-primary underline">Volver a consultar</a>
      </main>
    );
  }
  if (profile.status !== "AUTHENTICATED") redirect("/login");

  const { firstName, lastName } = profile.user;
  const date = new Intl.DateTimeFormat("es-CO", {
    dateStyle: "full", timeZone: "America/Bogota",
  }).format(new Date());

  return (
    <PrivateLayout name={`${firstName} ${lastName}`}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Inicio</h1>
        <p className="flex items-center gap-2 text-sm text-secondary">
          <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
          {date}
        </p>
      </div>
      <section className="relative isolate flex min-h-60 items-center overflow-hidden rounded-2xl border border-border bg-accent p-6 sm:p-10">
        <div className="max-sm:pb-24 sm:w-3/5">
          <p className="text-sm font-medium text-primary">Espacio de trabajo</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-primary-hover sm:text-4xl">
            Hola, {firstName}
          </h2>
          <p className="mt-3 text-base text-secondary">{BRANDING.tagline}</p>
        </div>
        <svg aria-hidden="true" viewBox="0 0 340 240" className="absolute right-0 bottom-0 -z-10 w-44 text-primary sm:w-2/5 sm:max-w-96">
          <circle cx="255" cy="205" r="175" className="fill-primary-soft" />
          <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M202 260Q171 149 269 51M192 205Q150 142 75 146M196 224Q246 154 328 145" />
            <path d="M197 167Q160 43 303 24Q298 148 197 167Z" className="fill-surface" />
            <path d="M185 193Q136 105 32 134Q93 222 185 193Z" className="fill-primary-soft" />
            <path d="M207 223Q233 125 363 137Q323 236 207 223Z" className="fill-primary" />
            <path d="M197 167Q211 108 269 51M185 193Q142 150 75 146" />
            <path d="M207 223Q260 177 328 156" className="stroke-primary-soft" />
          </g>
        </svg>
      </section>
    </PrivateLayout>
  );
}
