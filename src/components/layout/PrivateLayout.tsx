"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, Boxes, Package, Library, House, Shield, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Users, X } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { BRANDING } from "@/constants/branding";
import type { NavigationItem } from "@/server/auth/page-access";
import { signOut } from "@/services/auth.service";

const icons = { "/inventory": Boxes, "/help": BookOpen, "/products": Package, "/catalogs": Library, "/home": House, "/admin/users": Users, "/admin/roles": Shield };

type NavigationProps = {
  items: readonly NavigationItem[];
  compact?: boolean;
  onNavigate?: () => void;
};

function Navigation({ items, compact = false, onNavigate }: NavigationProps) {
  const pathname = usePathname();
  return (
    <nav aria-label="Principal" className="grid gap-1 p-3">
      {items.map(({ href, label }) => {
        const Icon = icons[href];
        return (
          <div key={href}>
            {href === items.find(item => item.href === "/catalogs" || item.href === "/products" || item.href === "/inventory")?.href && !compact && (
              <p className="mt-6 mb-2 px-3 text-xs font-medium tracking-wide text-primary-soft uppercase">Gestión operativa</p>
            )}
            {href === items.find(item => item.href.startsWith("/admin/"))?.href && !compact && (
              <p className="mt-6 mb-2 px-3 text-xs font-medium tracking-wide text-primary-soft uppercase">Administración</p>
            )}
            <a
              href={href}
              aria-current={pathname === href || pathname.startsWith(href + "/") ? "page" : undefined}
              title={compact ? label : undefined}
              onClick={onNavigate}
              className={`flex min-h-11 items-center gap-3 rounded-lg hover:bg-primary-hover aria-[current=page]:bg-primary aria-[current=page]:font-semibold ${compact ? "justify-center" : "px-3"}`}
            >
              <Icon aria-hidden="true" className="size-5 shrink-0" />
              <span className={compact ? "sr-only" : undefined}>{label}</span>
            </a>
          </div>
        );
      })}
    </nav>
  );
}

type Props = { name: string; navigation: readonly NavigationItem[]; children: ReactNode };

export function PrivateLayout({ name, navigation, children }: Props) {
  const [compact, setCompact] = useState(false);
  const [logout, setLogout] = useState<"ready" | "closing" | "uncertain">("ready");
  const pending = useRef(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const Toggle = compact ? PanelLeftOpen : PanelLeftClose;

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    function resize() {
      if (desktop.matches) drawer.current?.close();
    }
    function hide() {
      drawer.current?.close();
      if (shell.current) shell.current.hidden = true;
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    desktop.addEventListener("change", resize);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", restore);
    return () => {
      desktop.removeEventListener("change", resize);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  async function closeSession() {
    if (pending.current) return;
    pending.current = true;
    setLogout("closing");
    const result = await signOut();
    if (result.ok) window.location.replace("/login");
    else setLogout("uncertain");
  }

  if (logout === "uncertain") {
    return (
      <main className="m-auto grid max-w-md gap-4 p-6">
        <Alert role="alert" variant="error">No se pudo confirmar el cierre de sesión.</Alert>
        <Button onClick={() => window.location.replace("/login")}>Volver a consultar</Button>
      </main>
    );
  }

  return (
    <div ref={shell} className="private-shell fixed inset-0 flex min-h-0 min-w-0 flex-col overflow-hidden wrap-anywhere [&[hidden]]:hidden">
      <header className="flex shrink-0 items-center gap-2 border-b border-border bg-surface px-3 py-2 sm:gap-4 sm:px-5">
        <Button
          variant="ghost"
          className="w-10 shrink-0 max-lg:hidden"
          aria-label={compact ? "Expandir navegación" : "Contraer navegación"}
          aria-controls="sidebar"
          aria-expanded={!compact}
          onClick={() => setCompact(!compact)}
        >
          <Toggle aria-hidden="true" className="size-5 shrink-0" />
        </Button>
        <Button variant="ghost" className="w-10 shrink-0 lg:hidden" aria-label="Abrir navegación"
          aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}>
          <Menu aria-hidden="true" className="size-5 shrink-0" />
        </Button>
        <Image src={BRANDING.logo} width={40} height={40} alt={BRANDING.name} unoptimized className="shrink-0" />
        <span aria-hidden="true" className="hidden text-lg font-semibold tracking-tight text-primary-hover md:block">
          {BRANDING.name}
        </span>
        <span className="ml-auto min-w-0 text-right font-medium">{name}</span>
        <Button
          variant="ghost"
          icon={LogOut}
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
          loading={logout === "closing"}
          loadingText="Saliendo…"
          onClick={closeSession}
        >
          <span className="hidden sm:inline">Cerrar sesión</span>
        </Button>
      </header>

      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <aside id="sidebar" className={`hidden shrink-0 overflow-y-auto bg-sidebar pt-3 text-surface lg:block ${compact ? "w-16" : "w-60"}`}>
          <Navigation items={navigation} compact={compact} />
        </aside>
        <dialog
          ref={drawer}
          aria-label="Navegación"
          className="m-0 h-dvh max-h-none w-72 max-w-full bg-sidebar text-surface backdrop:bg-foreground/40"
        >
          <div className="flex items-center justify-between gap-2 border-b border-surface/20 py-3 pr-3 pl-6">
            <span className="font-semibold">{BRANDING.name}</span>
            <button type="button" aria-label="Cerrar navegación" className="grid size-10 place-items-center rounded-lg hover:bg-primary-hover"
              onClick={() => drawer.current?.close()}>
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>
          <Navigation items={navigation} onNavigate={() => drawer.current?.close()} />
        </dialog>
        <main className="private-content min-w-0 flex-1 overflow-auto p-5 sm:p-8 lg:p-10">{children}</main>
      </div>
    </div>
  );
}
