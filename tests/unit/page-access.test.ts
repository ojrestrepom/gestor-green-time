import assert from "node:assert/strict";
import test from "node:test";
import { countDate, countLabel, formatMoney } from "@/components/inventory/presentation";
import { PERMISSIONS } from "@/constants/permissions";
import { authorizePage, privateRoutes } from "@/server/auth/page-access";

const profile = {
  status: "AUTHENTICATED",
  user: { id: "synthetic", firstName: "Ana", lastName: "Díaz", email: "ana@example.invalid" },
  permissions: [],
} as const;

test("El Centro de ayuda admite una sesión normal sin permisos y entrega solo los datos de navegación", () => {
  const { navigation } = authorizePage("/help", profile, privateRoutes);
  assert.deepEqual(navigation, [{ href: "/home", label: "Inicio" }, { href: "/help", label: "Centro de ayuda" }]);
});

test("La misma política decide el acceso directo y la inclusión en el menú", () => {
  const routes = privateRoutes;
  const other = { ...profile, permissions: [PERMISSIONS.ROLES_READ] };
  assert.throws(() => authorizePage("/admin/users", other, routes), /NEXT_HTTP_ERROR_FALLBACK;404/);
  assert.equal(authorizePage("/admin/roles", other, routes).navigation.at(-1)?.label, "Roles");
  assert.throws(() => authorizePage("/admin/roles", profile, routes), /NEXT_HTTP_ERROR_FALLBACK;404/);
  const allowed = { ...profile, permissions: [PERMISSIONS.USERS_READ] };
  assert.deepEqual(authorizePage("/admin/users", allowed, routes).navigation, [
    { href: "/home", label: "Inicio" }, { href: "/help", label: "Centro de ayuda" }, { href: "/admin/users", label: "Usuarios" },
  ]);
  assert.throws(() => authorizePage("/home", allowed, []), /NEXT_HTTP_ERROR_FALLBACK;404/);
});

test("Inventarios exige permiso de lectura y aparece en el menú autorizado", () => {
  assert.throws(()=>authorizePage("/inventory",profile,privateRoutes), /NEXT_HTTP_ERROR_FALLBACK;404/);
  const allowed = {...profile,permissions:[PERMISSIONS.INVENTORY_READ]};
  assert.ok(authorizePage("/inventory",allowed,privateRoutes).navigation.some(item=>item.href==="/inventory"));
});

test("La presentación del conteo conserva la fecha y el valor decimal", () => {
  assert.equal(countDate("2027-01-02"),"02/01/2027");
  assert.equal(countLabel(1,"serie","series"),"1 serie");
  assert.equal(countLabel(0,"serie","series"),"0 series");
  assert.equal(formatMoney("1800000","COP",2),"$1.800.000 COP");
  assert.match(formatMoney("1800000.555","COP",2),/1\.800\.000,56/);
});

test("Sin sesión normal se vuelve a login sin resolver navegación privada", () => {
  for (const status of ["UNAUTHENTICATED", "DENIED", "PASSWORD_CHANGE_REQUIRED"] as const) {
    for (const path of ["/home", "/help"]) {
      assert.throws(() => authorizePage(path, { status }, privateRoutes),
        (error: unknown) => error instanceof Error && "digest" in error &&
          String(error.digest).includes(";/login;"));
    }
  }
});
