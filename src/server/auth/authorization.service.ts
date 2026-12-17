import { and, eq } from "drizzle-orm";
import { ERROR_STATUS } from "../../constants/error.constants";
import {
  ESSENTIAL_ADMIN_PERMISSIONS, isPermissionCode, type PermissionCode,
} from "../../constants/permissions";
import { permissions, rolePermissions, roles, userRoles, users } from "../db/schema";
import { AppError } from "../errors/app-error";
import type { SessionAccess, SessionDb } from "./session";

export type AuthorizedActor = {
  readonly userId: string;
  readonly sessionId: string;
  readonly permissions: readonly PermissionCode[];
};

// La asociación a roles no acredita que la sesión pueda operar.
export async function getEffectivePermissions(db: SessionDb, userId: string): Promise<PermissionCode[]> {
  const rows = await db.selectDistinct({ code: permissions.code }).from(users)
    .innerJoin(userRoles, eq(userRoles.userId, users.id))
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .innerJoin(rolePermissions, eq(rolePermissions.roleId, roles.id))
    .innerJoin(permissions, eq(permissions.code, rolePermissions.permissionCode))
    .where(and(eq(users.id, userId), eq(roles.isActive, true)));

  return rows.map(row => row.code).filter(isPermissionCode).sort();
}

function forbidden(): never {
  throw new AppError("No tiene autorización para esta operación.", ERROR_STATUS.FORBIDDEN, "FORBIDDEN");
}

function checkedCodes(codes: readonly PermissionCode[], allowEmpty = false) {
  if (!Array.isArray(codes) || (!allowEmpty && codes.length === 0)) {
    throw new TypeError("Se requiere una lista válida de permisos.");
  }
  const copy = [...codes];
  if (!copy.every(isPermissionCode)) throw new TypeError("Código de permiso no reconocido.");
  return copy;
}

export function createAuthorization(
  readAccess: () => Promise<SessionAccess>,
  resolve: (userId: string) => Promise<readonly PermissionCode[]>,
) {
  async function requireAuthenticatedUser(): Promise<AuthorizedActor> {
    const access = await readAccess();
    if (access.status === "UNAUTHENTICATED") {
      throw new AppError("Debe iniciar sesión.", ERROR_STATUS.UNAUTHORIZED, "UNAUTHORIZED");
    }
    if (access.status !== "AUTHENTICATED") forbidden();
    const { userId, sessionId } = access;
    return { userId, sessionId, permissions: await resolve(userId) };
  }

  async function requireCodes(codes: readonly PermissionCode[], match: "every" | "some") {
    const required = checkedCodes(codes);
    const actor = await requireAuthenticatedUser();
    if (!required[match](code => actor.permissions.includes(code))) forbidden();
    return actor;
  }

  return {
    requireAuthenticatedUser,
    requirePermission: (code: PermissionCode) => requireCodes([code], "every"),
    requireAllPermissions: (codes: readonly PermissionCode[]) => requireCodes(codes, "every"),
    requireAnyPermission: (codes: readonly PermissionCode[]) => requireCodes(codes, "some"),
  };
}

export function assertDelegablePermissions(
  effective: readonly PermissionCode[], requested: readonly PermissionCode[],
): void {
  const held = new Set(checkedCodes(effective, true));
  if (!checkedCodes(requested, true).every(code => held.has(code))) forbidden();
}

export function hasEssentialAdminPermissions(effective: readonly string[]): boolean {
  const held = new Set(effective.filter(isPermissionCode));
  return ESSENTIAL_ADMIN_PERMISSIONS.every(code => held.has(code));
}
