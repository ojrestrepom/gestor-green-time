import assert from "node:assert/strict";
import test from "node:test";
import { PERMISSIONS } from "@/constants/permissions";
import { authorizePage, privateRoutes } from "@/server/auth/page-access";

const profile = {
  status: "AUTHENTICATED",
  user: { id: "synthetic", firstName: "Ana", lastName: "Díaz", email: "ana@example.invalid" },
  permissions: [],
} as const;

test("Inicio admite una sesión normal sin permisos y entrega solo los datos de navegación", () => {
  const { navigation } = authorizePage("/home", profile, privateRoutes);
  assert.deepEqual(navigation, [{ href: "/home", label: "Inicio" }]);
});

test("La misma política decide el acceso directo y la inclusión en el menú", () => {
  const routes = privateRoutes;
  const other = { ...profile, permissions: [PERMISSIONS.ROLES_READ] };
  assert.throws(() => authorizePage("/admin/users", other, routes), /NEXT_HTTP_ERROR_FALLBACK;404/);
  assert.equal(authorizePage("/admin/roles", other, routes).navigation.at(-1)?.label, "Roles");
  assert.throws(() => authorizePage("/admin/roles", profile, routes), /NEXT_HTTP_ERROR_FALLBACK;404/);
  const allowed = { ...profile, permissions: [PERMISSIONS.USERS_READ] };
  assert.deepEqual(authorizePage("/admin/users", allowed, routes).navigation, [
    { href: "/home", label: "Inicio" }, { href: "/admin/users", label: "Usuarios" },
  ]);
  assert.throws(() => authorizePage("/home", allowed, []), /NEXT_HTTP_ERROR_FALLBACK;404/);
});

test("Sin sesión normal se vuelve a login sin resolver navegación privada", () => {
  for (const status of ["UNAUTHENTICATED", "DENIED", "PASSWORD_CHANGE_REQUIRED"] as const) {
    assert.throws(() => authorizePage("/home", { status }, privateRoutes),
      (error: unknown) => error instanceof Error && "digest" in error &&
        String(error.digest).includes(";/login;"));
  }
});
