import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseError } from "pg";
import {
  ESSENTIAL_ADMIN_PERMISSIONS as essential, PERMISSIONS, type PermissionCode,
} from "../../src/constants/permissions";
import { handleApiError } from "../../src/server/api/handle-api-error";
import {
  assertDelegablePermissions, createAuthorization, hasEssentialAdminPermissions,
} from "../../src/server/auth/authorization.service";
import { AppError } from "../../src/server/errors/app-error";

const { USERS_READ: read, USERS_CREATE: create, ROLES_READ: roles } = PERMISSIONS;
const unknown = "legacy.retired" as PermissionCode;
const session = { status: "AUTHENTICATED", userId: "actor", sessionId: "session" } as const;
const forbidden = (error: unknown) => error instanceof AppError &&
  error.code === "FORBIDDEN" && error.statusCode === 403;

for (const status of ["UNAUTHENTICATED", "DENIED", "PASSWORD_CHANGE_REQUIRED"] as const) {
  test(status + " bloquea antes de consultar permisos", async () => {
    const auth = createAuthorization(async () => ({ ...session, status }), async () => assert.fail());
    for (const run of [
      auth.requireAuthenticatedUser, () => auth.requirePermission(read),
      () => auth.requireAllPermissions([read]), () => auth.requireAnyPermission([read]),
    ]) {
      await assert.rejects(run, (error: unknown) => {
        const unauthenticated = status === "UNAUTHENTICATED";
        return error instanceof AppError && error.code === (unauthenticated ? "UNAUTHORIZED" : "FORBIDDEN")
          && handleApiError(error).status === (unauthenticated ? 401 : 403);
      });
    }
  });
}

test("una sesión y una resolución por comprobación, con actor mínimo", async () => {
  let reads = 0;
  let resolutions = 0;
  const auth = createAuthorization(async () => {
    reads++;
    return { ...session, extra: "privado" };
  }, async id => {
    assert.equal(id, session.userId);
    resolutions++;
    return [read, create];
  });
  const expected = { userId: "actor", sessionId: "session", permissions: [read, create] };
  assert.deepEqual(await auth.requirePermission(read), expected);
  assert.deepEqual(await auth.requireAllPermissions([read, create, read]), expected);
  assert.deepEqual(await auth.requireAnyPermission([roles, read]), expected);
  await assert.rejects(auth.requirePermission(roles), forbidden);
  await assert.rejects(auth.requireAllPermissions([read, roles]), forbidden);
  await assert.rejects(auth.requireAnyPermission([roles, roles]), forbidden);
  assert.equal(reads, 6);
  assert.equal(resolutions, 6);
});

test("requisitos inválidos no se convierten en permisos ni en denegaciones del usuario", async () => {
  const auth = createAuthorization(async () => session, async () => [read]);
  await assert.rejects(auth.requirePermission(unknown), TypeError);
  for (const requireCodes of [auth.requireAllPermissions, auth.requireAnyPermission]) {
    for (const codes of [[], [unknown], [read, unknown], Array<PermissionCode>(1)]) {
      await assert.rejects(requireCodes(codes), TypeError);
    }
  }
});

test("delegación limitada al subconjunto reconocido, incluidos vacíos y repetidos", () => {
  const held = [read, create];
  assertDelegablePermissions(held, held);
  assertDelegablePermissions(held, [read, read]);
  assertDelegablePermissions(held, []);
  assertDelegablePermissions([], []);
  assert.throws(() => assertDelegablePermissions([], [read]), forbidden);
  assert.throws(() => assertDelegablePermissions(held, [read, roles]), forbidden);
  assert.throws(() => assertDelegablePermissions(held, [read, unknown]), TypeError);
  assert.throws(() => assertDelegablePermissions([unknown], [unknown]), TypeError);
});

test("cada capacidad esencial es indispensable", () => {
  assert.ok(hasEssentialAdminPermissions(essential));
  assert.ok(hasEssentialAdminPermissions([...essential, PERMISSIONS.USERS_UPDATE, unknown]));
  assert.ok(!hasEssentialAdminPermissions([]));
  for (const missing of essential) {
    const others = essential.filter(code => code !== missing);
    assert.ok(!hasEssentialAdminPermissions([...others, ...others, unknown]));
  }
});

for (const stage of ["sesión", "permisos"]) {
  test("propaga el fallo de " + stage + " sin exponer el diagnóstico", async () => {
    const error = new DatabaseError("diagnóstico privado", 0, "error");
    error.code = "40001";
    const fail = async (): Promise<never> => { throw error; };
    const auth = createAuthorization(stage === "sesión" ? fail : async () => session, fail);
    await assert.rejects(auth.requirePermission(read), caught => caught === error);
    const response = handleApiError(error);
    assert.equal(response.status, 503);
    assert.doesNotMatch(await response.text(), /diagnóstico privado/);
  });
}
