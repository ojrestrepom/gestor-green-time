export const AUDIT_ENTITY_TYPES = { DOCUMENT: "inventory_document", UNIT: "inventory_unit", BOM: "product_bom", PRODUCT: "product", CATALOG: "catalog", USER: "user", ROLE: "role" } as const;
export const AUDIT_ACTIONS = {
  INVENTORY_CREATED: "inventory.created",
  INVENTORY_UPDATED: "inventory.updated",
  INVENTORY_DISCARDED: "inventory.discarded",
  INVENTORY_CONFIRMED: "inventory.confirmed",
  SERIAL_CORRECTED: "inventory.serial-corrected",
  BOMS_CREATED: "boms.created",
  BOMS_UPDATED: "boms.updated",
  BOMS_ITEM: "boms.item-changed",
  BOMS_PUBLISHED: "boms.published",
  BOMS_ARCHIVED: "boms.archived",
  PRODUCTS_MINIMUM: "products.minimum-changed",
  PRODUCTS_PRICE: "products.price-changed",
  PRODUCTS_SPECIFICATION: "products.specification-changed",
  PRODUCTS_FILE: "products.file-changed",
  PRODUCTS_PRIMARY: "products.primary-changed",
  PRODUCTS_CREATED: "products.created",
  PRODUCTS_UPDATED: "products.updated",
  PRODUCTS_STATUS: "products.status-changed",
  PRODUCTS_CODE: "products.code-changed",
  CATALOGS_INITIALIZED: "catalogs.initialized",
  CATALOGS_CREATED: "catalogs.created",
  CATALOGS_UPDATED: "catalogs.updated",
  CATALOGS_STATUS: "catalogs.status-changed",
  CATALOGS_BASE: "catalogs.base-changed",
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
  if (action === AUDIT_ACTIONS.SERIAL_CORRECTED) return AUDIT_ENTITY_TYPES.UNIT;
  if (action.startsWith("inventory.")) return AUDIT_ENTITY_TYPES.DOCUMENT;
  if (action.startsWith("boms.")) return AUDIT_ENTITY_TYPES.BOM;
  if (action.startsWith("products.")) return AUDIT_ENTITY_TYPES.PRODUCT;
  if (action.startsWith("catalogs.")) return AUDIT_ENTITY_TYPES.CATALOG;
  return action.startsWith("roles.") ? AUDIT_ENTITY_TYPES.ROLE : AUDIT_ENTITY_TYPES.USER;
}
