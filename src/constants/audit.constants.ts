export const AUDIT_ENTITY_TYPES = { USER: "user", ROLE: "role" } as const;
export const AUDIT_ACTIONS = {
  SYSTEM_ADMIN_CREATED: "system.admin-created",
  USERS_CREATED: "users.created",
  USERS_UPDATED: "users.updated",
  USERS_ACTIVATED: "users.activated",
  USERS_DEACTIVATED: "users.deactivated",
  USERS_ROLES_CHANGED: "users.roles-changed",
  USERS_PASSWORD_RESET: "users.password-reset",
  USERS_PASSWORD_CHANGED: "users.password-changed",
  USERS_SESSIONS_REVOKED: "users.sessions-revoked",
  ROLES_CREATED: "roles.created",
  ROLES_UPDATED: "roles.updated",
  ROLES_ACTIVATED: "roles.activated",
  ROLES_DEACTIVATED: "roles.deactivated",
  ROLES_PERMISSIONS_CHANGED: "roles.permissions-changed",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[keyof typeof AUDIT_ENTITY_TYPES];

const actions = new Set<string>(Object.values(AUDIT_ACTIONS));
const entities = new Set<string>(Object.values(AUDIT_ENTITY_TYPES));

export function isAuditAction(value: unknown): value is AuditAction {
  return typeof value === "string" && actions.has(value);
}

export function isAuditEntityType(value: unknown): value is AuditEntityType {
  return typeof value === "string" && entities.has(value);
}

export function auditEntityFor(action: AuditAction): AuditEntityType {
  if (!isAuditAction(action)) throw new TypeError("Acción de auditoría inválida.");
  return action.startsWith("roles.") ? AUDIT_ENTITY_TYPES.ROLE : AUDIT_ENTITY_TYPES.USER;
}
