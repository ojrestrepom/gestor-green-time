import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  AUDIT_ACTIONS as A, AUDIT_ENTITY_TYPES as E, auditEntityFor, isAuditAction,
  isAuditEntityType, type AuditAction,
} from "../../src/constants/audit.constants";
import { PERMISSIONS } from "../../src/constants/permissions";
import { selectAuditValues, validateAudit, type AuditInput } from "../../src/validators/audit.validation";

const id = randomUUID();
const other = randomUUID();
const user = { firstName: "Prueba", lastName: "Local", isActive: false };
const role = { code: "TEST", name: "Prueba", isActive: true };
const credentials = { mustChangePassword: false, temporaryPasswordExpiresAt: null };
const on = { isActive: true };
const off = { isActive: false };
const revoked = { revokedCount: 2 };
const read = PERMISSIONS.USERS_READ;

function entry(action: AuditAction, previousValues: AuditInput["previousValues"], newValues: AuditInput["newValues"]): AuditInput {
  return {
    actorId: action === A.SYSTEM_ADMIN_CREATED || action === A.CATALOGS_INITIALIZED ? null : id,
    entityId: other, entityType: auditEntityFor(action), action, previousValues, newValues,
  };
}
const currency = { catalog: "currencies" };
const cases = [
  entry(A.INVENTORY_CREATED, null, { code: "INI-00001", version: 1 }),
  entry(A.INVENTORY_UPDATED, null, { code: "AJU-00001", version: 2 }),
  entry(A.INVENTORY_DISCARDED, null, { code: "AJU-00002", version: 1 }),
  entry(A.INVENTORY_CONFIRMED, null, { code: "TRA-00001", version: 2 }),
  entry(A.SERIAL_CORRECTED, null, { previous: "SER-01", current: "SER-02", reason: "Registro corregido" }),
  entry(A.SYSTEM_ADMIN_CREATED, null, user),
  entry(A.USERS_CREATED, null, user),
  entry(A.USERS_UPDATED, { phone: "" }, { phone: null }),
  entry(A.USERS_ACTIVATED, off, on),
  entry(A.USERS_DEACTIVATED, on, off),
  entry(A.USERS_ROLES_CHANGED, { roleIds: [] }, { roleIds: [id] }),
  entry(A.USERS_PASSWORD_RESET, null, { mustChangePassword: true, temporaryPasswordExpiresAt: null }),
  entry(A.USERS_PASSWORD_CHANGED, credentials, credentials),
  entry(A.USERS_SESSIONS_REVOKED, null, revoked),
  entry(A.ROLES_CREATED, null, role),
  entry(A.PRODUCTS_CREATED, null, { currentCode: "TEST", name: "Uno", description: null, categoryId: id,
    baseUnitId: other, isActive: true, isPurchasable: false, isManufacturable: false,
    isSellable: false, tracksInventory: true, requiresSerialNumber: false }),
  entry(A.BOMS_CREATED, null, { productId: id, version: 1, sourceId: null, outputQuantity: "1", description: null }),
  entry(A.BOMS_UPDATED, { outputQuantity: "1" }, { outputQuantity: "2" }),
  entry(A.BOMS_ITEM, { item: null }, { item: { id, componentId: other, quantity: "2", sortOrder: 1, notes: null } }),
  entry(A.BOMS_PUBLISHED, { status: "DRAFT" }, { status: "ACTIVE" }),
  entry(A.BOMS_ARCHIVED, { status: "ACTIVE" }, { status: "ARCHIVED" }),
  entry(A.PRODUCTS_MINIMUM, { minimumStock: null }, { minimumStock: "0" }),
  entry(A.PRODUCTS_PRICE, { referenceSalePrice: null, saleCurrencyId: null, salePriceIncludesTax: null },
    { referenceSalePrice: "0", saleCurrencyId: id, salePriceIncludesTax: false }),
  entry(A.PRODUCTS_SPECIFICATION, { specification: null },
    { specification: { id, name: "A", value: "B", unit: null, sortOrder: 1 } }),
  entry(A.PRODUCTS_FILE, { file: null }, { file: { id, mediaType: "image/png", sizeBytes: 10, isPrimary: false } }),
  entry(A.PRODUCTS_PRIMARY, { imageId: null }, { imageId: id }),
  entry(A.PRODUCTS_UPDATED, { isSellable: false }, { isSellable: true }),
  entry(A.PRODUCTS_CODE, { currentCode: "A" }, { currentCode: "B" }),
  entry(A.PRODUCTS_STATUS, on, off),
  entry(A.CATALOGS_INITIALIZED, null, { ...currency, ...role }),
  entry(A.CATALOGS_CREATED, null, { ...currency, ...role }),
  entry(A.CATALOGS_UPDATED, { ...currency, name: "Uno" }, { ...currency, name: "Dos" }),
  entry(A.CATALOGS_STATUS, { ...currency, ...on }, { ...currency, ...off }),
  entry(A.CATALOGS_BASE, { ...currency, isBase: false }, { ...currency, isBase: true }),
  entry(A.ROLES_UPDATED, { name: "Uno" }, { name: "Dos" }),
  entry(A.ROLES_ACTIVATED, off, on),
  entry(A.ROLES_DEACTIVATED, on, off),
  entry(A.ROLES_PERMISSIONS_CHANGED, { permissionCodes: [] }, { permissionCodes: [read] }),
];

function invalid(input: unknown) {
  assert.throws(() => validateAudit(input as AuditInput), {
    name: "TypeError", message: "Registro de auditoría inválido.",
  });
}

test("catálogo de acciones distinto del catálogo de permisos", () => {
  assert.equal(cases.length, Object.keys(A).length);
  assert.deepEqual(new Set(cases.map(c => c.action)), new Set(Object.values(A)));
  assert.deepEqual(Object.values(E), ["inventory_document", "inventory_unit", "product_bom", "product", "catalog", "user", "role"]);
  assert.ok(!isAuditAction(read) && !isAuditAction("users.deleted") && !isAuditEntityType("account"));
  invalid({ ...cases[1], action: read });
  invalid({ ...cases[1], entityType: "account" });
});

for (const event of cases) {
  test(event.action + " exige entidad, actor, valores y atributos coherentes", () => {
    const entityType = event.action === A.SERIAL_CORRECTED ? E.UNIT :
      event.action.startsWith("inventory.") ? E.DOCUMENT : event.action.startsWith("boms.") ? E.BOM : event.action.startsWith("products.") ? E.PRODUCT :
      event.action.startsWith("catalogs.") ? E.CATALOG : event.action.startsWith("roles.") ? E.ROLE : E.USER;
    assert.ok(isAuditAction(event.action) && isAuditEntityType(entityType));
    assert.equal(event.entityType, entityType);
    assert.deepEqual(validateAudit(event), event);
    invalid({ ...event, actorId: event.actorId ? null : id });
    invalid({ ...event, entityType: entityType === E.USER ? E.ROLE : E.USER });
    invalid({ ...event, actorId: "x" });
    invalid({ ...event, entityId: "x" });
    invalid({ ...event, newValues: null });
    invalid({ ...event, previousValues: undefined });
    invalid({ ...event, newValues: { ...event.newValues, extra: "synthetic" } });
    invalid({ ...event, previousValues: { ...event.previousValues, extra: "synthetic" } });
  });
}

test("selectores limitan atributos y el contrato rechaza entradas sin seleccionar", () => {
  const extra = {
    password: "synthetic", passwordHash: "synthetic", token: "synthetic",
    cookies: ["synthetic"], secret: "synthetic", connectionString: "synthetic",
    headers: { authorization: "synthetic" }, accounts: [{ accessToken: "synthetic" }],
    sessions: [{ token: "synthetic" }], refreshToken: "synthetic",
  };
  assert.deepEqual(selectAuditValues(A.USERS_CREATED, null, { ...user, ...extra }),
    { previousValues: null, newValues: user });
  assert.deepEqual(selectAuditValues(A.USERS_SESSIONS_REVOKED, null, { ...user, ...extra, ...revoked }),
    { previousValues: null, newValues: revoked });
  for (const bad of [extra, [extra], { nested: extra }]) {
    invalid(entry(A.USERS_CREATED, null, { ...user, phone: bad }));
    invalid(entry(A.USERS_ROLES_CHANGED, { roleIds: [] }, { roleIds: [id, bad] }));
  }
  invalid({ ...cases[1], ...extra });
  invalid({ ...cases[1], id });
  invalid({ ...cases[1], createdAt: new Date() });
  invalid(entry(A.USERS_CREATED, null, { ...user, ...extra }));
  invalid(entry(A.USERS_CREATED, null, {}));
  invalid(entry(A.USERS_SESSIONS_REVOKED, null, { ...revoked, email: "synthetic@example.invalid" }));
});

test("cambios mínimos distinguen null, ausencia, vacío y valores iguales", () => {
  const before = { ...user, phone: null, jobTitle: "Uno" };
  const after = { ...user, phone: "", jobTitle: "Dos" };
  const result = { previousValues: { phone: null, jobTitle: "Uno" }, newValues: { phone: "", jobTitle: "Dos" } };
  assert.deepEqual(selectAuditValues(A.USERS_UPDATED, before, after), result);
  assert.equal(selectAuditValues(A.USERS_UPDATED, before, before), null);
  assert.equal(validateAudit(entry(A.ROLES_UPDATED, { name: "Uno" }, { name: "Uno" })), null);
  invalid(entry(A.USERS_UPDATED, {}, { phone: null }));
  invalid(entry(A.USERS_UPDATED, { phone: undefined }, { phone: "" }));
  invalid(entry(A.ROLES_UPDATED, { name: "Uno" }, { description: "Dos" }));
  invalid(entry(A.USERS_UPDATED, off, on));
  invalid(entry(A.USERS_ACTIVATED, on, off));
  invalid(entry(A.ROLES_DEACTIVATED, off, off));
});

test("conjuntos canónicos de UUID y permisos sin cambios por orden", () => {
  const ids = [id, other];
  assert.equal(selectAuditValues(A.USERS_ROLES_CHANGED, { roleIds: ids },
    { roleIds: [other, id.toUpperCase(), id] }), null);
  assert.deepEqual(selectAuditValues(A.USERS_ROLES_CHANGED, { roleIds: [] },
    { roleIds: [other, id, id] })?.newValues, { roleIds: [...ids].sort() });
  const codes = [read, PERMISSIONS.ROLES_READ];
  assert.equal(selectAuditValues(A.ROLES_PERMISSIONS_CHANGED, { permissionCodes: codes },
    { permissionCodes: [codes[1], read, read] }), null);
  assert.deepEqual(selectAuditValues(A.ROLES_PERMISSIONS_CHANGED, { permissionCodes: [] },
    { permissionCodes: [...codes, read] })?.newValues, { permissionCodes: [...codes].sort() });
  invalid(entry(A.ROLES_PERMISSIONS_CHANGED, { permissionCodes: [] }, { permissionCodes: [read, "legacy.read"] }));
  invalid(entry(A.USERS_ROLES_CHANGED, { roleIds: [] }, { roleIds: ["x"] }));
});

test("fechas UTC deterministas, operaciones de credenciales y cantidades", () => {
  for (const date of ["2026-01-01T01:00:00+01:00", new Date("2026-01-01T00:00:00Z")]) {
    assert.equal(selectAuditValues(A.USERS_PASSWORD_RESET, credentials,
      { ...credentials, temporaryPasswordExpiresAt: date })?.newValues.temporaryPasswordExpiresAt,
      "2026-01-01T00:00:00.000Z");
  }
  for (const date of ["x", new Date(NaN), 1]) {
    invalid(entry(A.USERS_PASSWORD_RESET, null, { ...credentials, temporaryPasswordExpiresAt: date }));
  }
  for (const count of [-1, 1.1, "2", NaN]) {
    invalid(entry(A.USERS_SESSIONS_REVOKED, null, { revokedCount: count }));
  }
  assert.ok(validateAudit(entry(A.USERS_SESSIONS_REVOKED, null, { revokedCount: 0 })));
  for (const action of [A.USERS_PASSWORD_CHANGED, A.USERS_PASSWORD_RESET]) {
    assert.ok(validateAudit(entry(action, credentials, credentials)));
  }
});
