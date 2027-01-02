import { notFound, redirect } from "next/navigation";
import { PERMISSIONS, isPermissionCode, type PermissionCode } from "@/constants/permissions";
import type { sessionProfile } from "./auth";

type RouteDefinition = {
  href: string;
  label: string;
  permission: PermissionCode | null;
};

export const privateRoutes = [
  { href: "/home", label: "Inicio", permission: null },
  { href: "/help", label: "Centro de ayuda", permission: null },
  { href: "/catalogs", label: "Catálogos", permission: PERMISSIONS.CATALOGS_READ },
  { href: "/products", label: "Productos", permission: PERMISSIONS.PRODUCTS_READ },
  { href: "/inventory", label: "Inventarios", permission: PERMISSIONS.INVENTORY_READ },
  { href: "/admin/users", label: "Usuarios", permission: PERMISSIONS.USERS_READ },
  { href: "/admin/roles", label: "Roles", permission: PERMISSIONS.ROLES_READ },
] as const satisfies readonly RouteDefinition[];

export type PrivatePath = typeof privateRoutes[number]["href"];
export type NavigationItem = { href: PrivatePath; label: string };

type PrivateRoute = RouteDefinition & { href: PrivatePath };
type Profile = Awaited<ReturnType<typeof sessionProfile>>;

export function authorizePage(path: string, profile: Profile, routes: readonly PrivateRoute[]) {
  if (profile.status !== "AUTHENTICATED") redirect("/login");

  const { permissions, user } = profile;
  function allowed({ permission }: PrivateRoute) {
    return permission === null ||
      (isPermissionCode(permission) && permissions.includes(permission));
  }

  const target = routes.find(route => route.href === path);
  if (!target || !allowed(target)) notFound();

  const navigation = routes.filter(allowed).map(({ href, label }) => ({ href, label }));
  return { user, navigation, permissions };
}
