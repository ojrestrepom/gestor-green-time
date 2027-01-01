const definitions = {
  USERS_READ: {
    code: "users.read", module: "users",
    name: "Consultar usuarios", description: "Ver el listado y el detalle de los usuarios.",
  },
  USERS_CREATE: {
    code: "users.create", module: "users",
    name: "Crear usuarios", description: "Registrar nuevas cuentas de usuario.",
  },
  USERS_UPDATE: {
    code: "users.update", module: "users",
    name: "Modificar usuarios", description: "Editar los datos del perfil de un usuario.",
  },
  USERS_CHANGE_STATUS: {
    code: "users.change-status", module: "users",
    name: "Cambiar estado de usuarios", description: "Activar o inactivar cuentas de usuario.",
  },
  USERS_RESET_PASSWORD: {
    code: "users.reset-password", module: "users",
    name: "Restablecer contraseñas", description: "Emitir una contraseña temporal para recuperar el acceso.",
  },
  USERS_REVOKE_SESSIONS: {
    code: "users.revoke-sessions", module: "users",
    name: "Revocar sesiones", description: "Invalidar las sesiones de un usuario.",
  },
  USERS_ASSIGN_ROLES: {
    code: "users.assign-roles", module: "users",
    name: "Asignar roles a usuarios", description: "Gestionar los roles asignados a cada usuario.",
  },
  ROLES_READ: {
    code: "roles.read", module: "roles",
    name: "Consultar roles", description: "Ver los roles y los permisos asociados.",
  },
  ROLES_CREATE: {
    code: "roles.create", module: "roles",
    name: "Crear roles", description: "Registrar nuevos roles configurables.",
  },
  ROLES_UPDATE: {
    code: "roles.update", module: "roles",
    name: "Modificar roles", description: "Editar los datos descriptivos de un rol.",
  },
  ROLES_CHANGE_STATUS: {
    code: "roles.change-status", module: "roles",
    name: "Cambiar estado de roles", description: "Activar o inactivar roles configurables.",
  },
  ROLES_ASSIGN_PERMISSIONS: {
    code: "roles.assign-permissions", module: "roles",
    name: "Asignar permisos a roles", description: "Gestionar las concesiones de permisos de un rol.",
  },
  PERMISSIONS_READ: {
    code: "permissions.read", module: "permissions",
    name: "Consultar permisos", description: "Consultar el catálogo de permisos reconocidos.",
  },
  CATALOGS_READ: {
    code: "catalogs.read", module: "catalogs", name: "Consultar catálogos", description: "Ver catálogos y ubicaciones.",
  },
  CATALOGS_CREATE: {
    code: "catalogs.create", module: "catalogs", name: "Crear registros", description: "Agregar registros a los catálogos.",
  },
  CATALOGS_UPDATE: {
    code: "catalogs.update", module: "catalogs", name: "Modificar registros", description: "Editar catálogos y elegir la moneda base.",
  },
  CATALOGS_CHANGE_STATUS: {
    code: "catalogs.change-status", module: "catalogs", name: "Cambiar estado", description: "Activar e inactivar registros de catálogos.",
  },
  PRODUCTS_READ: {
    code: "products.read", module: "products", name: "Consultar productos",
    description: "Consultar referencias y exportar el listado.",
  },
  PRODUCTS_CREATE: {
    code: "products.create", module: "products", name: "Crear productos",
    description: "Registrar nuevas referencias.",
  },
  PRODUCTS_UPDATE: {
    code: "products.update", module: "products", name: "Modificar productos",
    description: "Editar información general y capacidades.",
  },
  PRODUCTS_CHANGE_STATUS: {
    code: "products.change-status", module: "products", name: "Cambiar estado de productos",
    description: "Activar e inactivar referencias.",
  },
  PRODUCTS_CHANGE_CODE: {
    code: "products.change-code", module: "products", name: "Cambiar código de productos",
    description: "Sustituir el código comercial vigente.",
  },
  PRODUCTS_MANAGE_PRICES: {
    code: "products.manage-prices", module: "products", name: "Administrar precios",
    description: "Registrar, modificar o retirar el precio de referencia.",
  },
  PRODUCTS_MANAGE_FILES: {
    code: "products.manage-files", module: "products", name: "Administrar archivos",
    description: "Adjuntar o retirar archivos y elegir la imagen principal.",
  },
  PRODUCTS_MANAGE_BOMS: {
    code: "products.manage-boms", module: "products", name: "Administrar composiciones",
    description: "Crear y copiar versiones y editar borradores y sus componentes.",
  },
  PRODUCTS_PUBLISH_BOMS: {
    code: "products.publish-boms", module: "products", name: "Publicar composiciones",
    description: "Publicar el borrador y archivar la composición vigente anterior.",
  },
  INVENTORY_READ: {
    code: "inventory.read", module: "inventory", name: "Consultar inventarios",
    description: "Consultar existencias, documentos, Kardex y unidades serializadas.",
  },
  INVENTORY_MANAGE_INITIAL: {
    code: "inventory.manage-initial", module: "inventory", name: "Preparar inventario inicial",
    description: "Crear, editar y descartar borradores de inventario inicial.",
  },
  INVENTORY_CONFIRM_INITIAL: {
    code: "inventory.confirm-initial", module: "inventory", name: "Confirmar inventario inicial",
    description: "Confirmar documentos de inventario inicial.",
  },
  INVENTORY_MANAGE_ADJUSTMENTS: {
    code: "inventory.manage-adjustments", module: "inventory", name: "Preparar ajustes",
    description: "Crear, editar y descartar borradores de ajustes.",
  },
  INVENTORY_CONFIRM_ADJUSTMENTS: {
    code: "inventory.confirm-adjustments", module: "inventory", name: "Confirmar ajustes",
    description: "Confirmar ajustes de inventario.",
  },
  INVENTORY_MANAGE_TRANSFERS: {
    code: "inventory.manage-transfers", module: "inventory", name: "Preparar transferencias",
    description: "Crear, editar y descartar borradores de transferencias.",
  },
  INVENTORY_CONFIRM_TRANSFERS: {
    code: "inventory.confirm-transfers", module: "inventory", name: "Confirmar transferencias",
    description: "Confirmar transferencias.",
  },
  INVENTORY_CORRECT_SERIALS: {
    code: "inventory.correct-serials", module: "inventory", name: "Corregir series",
    description: "Corregir números de serie registrados.",
  },
  INVENTORY_READ_COSTS: {
    code: "inventory.read-costs", module: "inventory", name: "Consultar costos",
    description: "Consultar costos y valoración económica.",
  },
  INVENTORY_MANAGE_COSTS: {
    code: "inventory.manage-costs", module: "inventory", name: "Gestionar costos",
    description: "Registrar, completar y corregir valoraciones.",
  },
} as const;

export const permissionCatalog = Object.values(definitions);
export type PermissionCode = (typeof permissionCatalog)[number]["code"];

export const PERMISSIONS = Object.fromEntries(
  Object.entries(definitions).map(([key, permission]) => [key, permission.code]),
) as { readonly [K in keyof typeof definitions]: (typeof definitions)[K]["code"] };

// INV-94. Cada operación exige todos los permisos de su fila.
export const inventoryAccess = {
  read: [PERMISSIONS.INVENTORY_READ],
  manageInitial: [PERMISSIONS.INVENTORY_READ, PERMISSIONS.INVENTORY_MANAGE_INITIAL],
  confirmInitial: [PERMISSIONS.INVENTORY_READ, PERMISSIONS.INVENTORY_CONFIRM_INITIAL],
  manageAdjustments: [PERMISSIONS.INVENTORY_READ, PERMISSIONS.INVENTORY_MANAGE_ADJUSTMENTS],
  confirmAdjustments: [PERMISSIONS.INVENTORY_READ, PERMISSIONS.INVENTORY_CONFIRM_ADJUSTMENTS],
  manageTransfers: [PERMISSIONS.INVENTORY_READ, PERMISSIONS.INVENTORY_MANAGE_TRANSFERS],
  confirmTransfers: [PERMISSIONS.INVENTORY_READ, PERMISSIONS.INVENTORY_CONFIRM_TRANSFERS],
  correctSerials: [PERMISSIONS.INVENTORY_READ, PERMISSIONS.INVENTORY_CORRECT_SERIALS],
  readCosts: [PERMISSIONS.INVENTORY_READ, PERMISSIONS.INVENTORY_READ_COSTS],
  manageCosts: [PERMISSIONS.INVENTORY_READ, PERMISSIONS.INVENTORY_READ_COSTS, PERMISSIONS.INVENTORY_MANAGE_COSTS],
} as const satisfies Record<string, readonly PermissionCode[]>;

const recognized = new Set<string>(permissionCatalog.map(p => p.code));

export function isPermissionCode(value: unknown): value is PermissionCode {
  return typeof value === "string" && recognized.has(value);
}

export const SYSTEM_ADMIN = {
  code: "SYSTEM_ADMIN",
  name: "Administrador del sistema",
  description: "Rol protegido con todos los permisos reconocidos por Green Time.",
  isSystem: true,
  isActive: true,
} as const;

export const ESSENTIAL_ADMIN_PERMISSIONS = [
  PERMISSIONS.USERS_READ,
  PERMISSIONS.USERS_CREATE,
  PERMISSIONS.USERS_CHANGE_STATUS,
  PERMISSIONS.USERS_RESET_PASSWORD,
  PERMISSIONS.USERS_ASSIGN_ROLES,
  PERMISSIONS.ROLES_READ,
  PERMISSIONS.ROLES_CREATE,
  PERMISSIONS.ROLES_CHANGE_STATUS,
  PERMISSIONS.ROLES_ASSIGN_PERMISSIONS,
  PERMISSIONS.PERMISSIONS_READ,
] as const satisfies readonly PermissionCode[];
