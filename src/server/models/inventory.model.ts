import { sql } from "drizzle-orm";
import { boolean, check, date, foreignKey, index, integer, numeric, pgTable, primaryKey,
  text, timestamp, unique, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { currencies, unitsOfMeasure, warehouseLocations } from "./catalog.model";
import { products } from "./product.model";
import { users } from "./user.model";

const id = () => uuid("id").defaultRandom().primaryKey();
const product = () => uuid("product_id").notNull().references(() => products.id);
const location = () => uuid("location_id").notNull().references(() => warehouseLocations.id);
const actor = () => uuid("created_by").notNull().references(() => users.id);
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const version = () => integer("version").notNull().default(1);
const currency = () => uuid("currency_id").notNull().references(() => currencies.id);
// Un numeric con escala declarada redondearía antes del CHECK.
const decimal = (c: AnyPgColumn, scale = 6, digits = 30) =>
  sql`min_scale(${c}) <= ${sql.raw(String(scale))} and abs(${c}) < ${sql.raw("1e" + digits)}`;
const quality = (name = "quality") => text(name, { enum: ["PENDING", "ESTIMATED", "DOCUMENTED"] }).notNull();
const validCost = (q: AnyPgColumn, cost: AnyPgColumn) => sql`
  ((${q} = 'PENDING' and ${cost} is null) or
   (${q} in ('ESTIMATED','DOCUMENTED') and ${cost} is not null and ${cost} >= 0))`;

export const inventoryDocuments = pgTable("inventory_documents", {
  id: id(), code: text("code").notNull().unique().$defaultFn(() => ""),
  type: text("type", { enum: ["INITIAL", "ADJUSTMENT_IN", "ADJUSTMENT_OUT", "TRANSFER"] }).notNull(),
  status: text("status", { enum: ["DRAFT", "CONFIRMED"] }).notNull().default("DRAFT"),
  locationId: location(), destinationId: uuid("destination_id").references(() => warehouseLocations.id),
  correctsId: uuid("corrects_id").references((): AnyPgColumn => inventoryDocuments.id),
  reason: text("reason"), notes: text("notes"), countedOn: date("counted_on"),
  createdAt: created(), createdBy: actor(), version: version(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  confirmedBy: uuid("confirmed_by").references(() => users.id),
}, t => [
  check("inv_document_type", sql`${t.type} in ('INITIAL','ADJUSTMENT_IN','ADJUSTMENT_OUT','TRANSFER')
    and (${t.type} = 'TRANSFER') = (${t.destinationId} is not null)
    and ${t.locationId} is distinct from ${t.destinationId} and ${t.id} is distinct from ${t.correctsId}`),
  check("inv_confirmation", sql`${t.version} > 0 and (
    (${t.status} = 'DRAFT' and ${t.confirmedAt} is null and ${t.confirmedBy} is null) or
    (${t.status} = 'CONFIRMED' and ${t.confirmedAt} is not null and ${t.confirmedBy} is not null
      and (${t.type} <> 'INITIAL' or ${t.countedOn} is not null)
      and ((${t.type} in ('INITIAL','TRANSFER') and ${t.correctsId} is null) or nullif(trim(${t.reason}),'') is not null)))`),
  index("inv_documents_list").on(t.type, t.status, t.createdAt),
]);

export const inventoryLines = pgTable("inventory_lines", {
  id: id(), documentId: uuid("document_id").notNull().references(() => inventoryDocuments.id),
  productId: product(), unitId: uuid("unit_id").notNull().references(() => unitsOfMeasure.id),
  quantity: numeric("quantity").notNull(), counted: numeric("counted"), reviewedBalance: numeric("reviewed_balance"),
  reviewedVersion: integer("reviewed_version"), notes: text("notes"),
}, t => [
  unique("inv_line_product").on(t.id, t.productId), index("inv_lines_doc").on(t.documentId),
  check("inv_line_quantity", sql`${decimal(t.quantity,6,18)} and ${t.quantity} >= 0`),
  check("inv_count_review", sql`num_nonnulls(${t.counted},${t.reviewedBalance},${t.reviewedVersion}) in (0,3)
    and ${t.counted} >= 0 and ${decimal(t.counted)} and ${t.reviewedBalance} >= 0 and ${decimal(t.reviewedBalance)}
    and ${t.reviewedVersion} >= 0 and abs(${t.counted}-${t.reviewedBalance}) = ${t.quantity}`),
]);

const lineRef = () => ({ lineId: uuid("line_id").notNull(), productId: uuid("product_id").notNull() });
const lineKey = (t: { lineId: AnyPgColumn; productId: AnyPgColumn }, name: string) =>
  foreignKey({ name, columns: [t.lineId, t.productId], foreignColumns: [inventoryLines.id, inventoryLines.productId] });

export const inventoryInitializations = pgTable("inventory_initializations", {
  ...lineRef(), locationId: location(),
}, t => [
  primaryKey({ columns: [t.productId, t.locationId] }), unique("inv_initial_line").on(t.lineId),
  lineKey(t, "inv_initial_product"), index("inv_initial_location").on(t.locationId),
]);

export const inventoryMovements = pgTable("inventory_movements", {
  id: id(), ...lineRef(), locationId: location(), quantity: numeric("quantity").notNull(),
  balanceAfter: numeric("balance_after").notNull(), version: version(),
}, t => [
  lineKey(t, "inv_movement_line"), unique("inv_movement_product").on(t.id, t.productId),
  unique("inv_movement_leg").on(t.lineId, t.locationId),
  unique("inv_local_order").on(t.productId, t.locationId, t.version),
  index("inv_movements_location").on(t.locationId),
  check("inv_movement_amount", sql`${t.quantity} <> 0 and ${decimal(t.quantity,6,18)} and ${t.version} > 0
    and ${t.balanceAfter} >= 0 and ${decimal(t.balanceAfter)}`),
]);

export const inventoryBalances = pgTable("inventory_balances", {
  productId: product(), locationId: location(), quantity: numeric("quantity").notNull(), version: version(),
}, t => [
  primaryKey({ columns: [t.productId, t.locationId] }), index("inv_stock_location").on(t.locationId),
  check("inv_balance", sql`${t.quantity} >= 0 and ${decimal(t.quantity)} and ${t.version} > 0`),
]);

export const inventoryUnits = pgTable("inventory_units", {
  id: id(), productId: product(), locationId: uuid("location_id").references(() => warehouseLocations.id),
  status: text("status", { enum: ["IN_STOCK","OUT_OF_STOCK"] }).notNull(),
  createdAt: created(), notes: text("notes"), version: version(),
}, t => [
  unique("inv_unit_product").on(t.id, t.productId), index("inv_units_stock").on(t.productId, t.locationId),
  check("inv_unit_status", sql`${t.version} > 0 and ${t.status} in ('IN_STOCK','OUT_OF_STOCK')
    and (${t.status} = 'IN_STOCK') = (${t.locationId} is not null)`),
]);

const unitKey = (t: { unitId: AnyPgColumn; productId: AnyPgColumn }, name: string) =>
  foreignKey({ name, columns: [t.unitId, t.productId], foreignColumns: [inventoryUnits.id, inventoryUnits.productId] });

export const inventorySerialNumbers = pgTable("inventory_serial_numbers", {
  id: id(), unitId: uuid("unit_id").notNull(), productId: uuid("product_id").notNull(),
  serialNumber: text("serial_number").notNull(), isCurrent: boolean("is_current").notNull().default(true),
  createdBy: actor(), createdAt: created(), reason: text("reason"),
}, t => [
  unitKey(t, "inv_serial_unit"),
  uniqueIndex("inv_reserved_serial").on(t.productId, sql`upper(${t.serialNumber})`),
  uniqueIndex("inv_current_serial").on(t.unitId).where(sql`${t.isCurrent}`),
  check("inv_serial_text", sql`trim(${t.serialNumber}) = ${t.serialNumber} and ${t.serialNumber} <> ''`),
]);

export const inventoryLineUnits = pgTable("inventory_line_units", {
  id: id(), ...lineRef(), unitId: uuid("unit_id"), serialNumber: text("serial_number"),
}, t => [
  lineKey(t, "inv_line_unit_line"), unitKey(t, "inv_line_unit_owner"),
  unique("inv_line_unit_id").on(t.id, t.lineId), unique("inv_line_unit_once").on(t.lineId, t.unitId),
  check("inv_line_identity", sql`num_nonnulls(${t.unitId},${t.serialNumber}) = 1 and trim(${t.serialNumber}) <> ''`),
]);

export const inventoryMovementUnits = pgTable("inventory_movement_units", {
  movementId: uuid("movement_id").notNull(), unitId: uuid("unit_id").notNull(), productId: uuid("product_id").notNull(),
}, t => [
  primaryKey({ columns: [t.movementId, t.unitId] }), unitKey(t, "inv_moved_unit"),
  foreignKey({ name: "inv_moved_product", columns: [t.movementId,t.productId],
    foreignColumns: [inventoryMovements.id,inventoryMovements.productId] }),
  index("inv_unit_history").on(t.unitId),
]);

export const inventoryEntryCosts = pgTable("inventory_entry_costs", {
  id: id(), lineId: uuid("line_id").notNull().references(() => inventoryLines.id),
  lineUnitId: uuid("line_unit_id"), currencyId: currency(), unitCost: numeric("unit_cost"),
  quality: quality(), reason: text("reason"), source: text("source"),
}, t => [
  foreignKey({ name: "inv_cost_line_unit", columns: [t.lineUnitId,t.lineId],
    foreignColumns: [inventoryLineUnits.id,inventoryLineUnits.lineId] }),
  unique("inv_entry_scope").on(t.lineId,t.lineUnitId).nullsNotDistinct(),
  check("inv_entry_cost", sql`${validCost(t.quality,t.unitCost)} and ${decimal(t.unitCost,6,18)}
    and (${t.unitCost} <> 0 or nullif(trim(${t.reason}),'') is not null)`),
]);

export const inventoryMovementCosts = pgTable("inventory_movement_costs", {
  id: id(), movementId: uuid("movement_id").notNull().references(() => inventoryMovements.id),
  unitId: uuid("unit_id"), currencyId: currency(), amount: numeric("amount"), quality: quality(),
}, t => [
  foreignKey({ name: "inv_cost_moved_unit", columns: [t.movementId,t.unitId],
    foreignColumns: [inventoryMovementUnits.movementId,inventoryMovementUnits.unitId] }),
  unique("inv_movement_scope").on(t.movementId,t.unitId).nullsNotDistinct(),
  check("inv_movement_cost", sql`${validCost(t.quality,t.amount)} and ${decimal(t.amount,12,48)}`),
]);

export const inventoryValuations = pgTable("inventory_valuations", {
  id: id(), productId: product(), unitId: uuid("unit_id"), currencyId: currency(),
  quantity: numeric("quantity").notNull(), knownAmount: numeric("known_amount").notNull(),
  pendingQuantity: numeric("pending_quantity").notNull(), quality: quality(),
  needsReconciliation: boolean("needs_reconciliation").notNull().default(false), version: version(),
}, t => [
  unitKey(t, "inv_valuation_unit"), unique("inv_valuation_scope").on(t.productId,t.unitId).nullsNotDistinct(),
  check("inv_valuation_totals", sql`${t.version} > 0 and ${decimal(t.quantity)} and ${decimal(t.pendingQuantity)}
    and ${t.pendingQuantity} between 0 and ${t.quantity} and ${t.knownAmount} >= 0
    and ${decimal(t.knownAmount,12,48)} and (${t.unitId} is null or ${t.quantity} in (0,1))
    and (${t.quantity} > 0 or ${t.knownAmount} = 0)`),
  check("inv_valuation_state", sql`${t.quality} in ('PENDING','DOCUMENTED','ESTIMATED')
    and (${t.quality} = 'PENDING') = (${t.pendingQuantity} > 0 or ${t.needsReconciliation} or ${t.quantity} = 0)
    and (not ${t.needsReconciliation} or (${t.unitId} is null and ${t.quantity} > 0))`),
]);

export const inventoryValuationEvents = pgTable("inventory_valuation_events", {
  id: id(), valuationId: uuid("valuation_id").notNull().references(() => inventoryValuations.id),
  entryCostId: uuid("entry_cost_id").references(() => inventoryEntryCosts.id),
  version: version(), createdAt: created(), createdBy: actor(), reason: text("reason").notNull(),
  type: text("type", { enum: ["COMPLETE","CORRECT","RECONCILE"] }).notNull(),
  quantity: numeric("quantity").notNull(), previousAmount: numeric("previous_amount"),
  amount: numeric("amount").notNull(), previousQuality: quality("previous_quality"), quality: quality(),
}, t => [
  unique("inv_event_version").on(t.valuationId,t.version),
  check("inv_event_change", sql`${t.version} > 0 and trim(${t.reason}) <> ''
    and ${t.type} in ('COMPLETE','CORRECT','RECONCILE') and ${t.quantity} > 0 and ${decimal(t.quantity)}
    and ${validCost(t.previousQuality,t.previousAmount)} and ${decimal(t.previousAmount,12,48)}
    and ${validCost(t.quality,t.amount)} and ${decimal(t.amount,12,48)}`),
]);

export type InventoryDocument = typeof inventoryDocuments.$inferSelect;
export type InventoryLine = typeof inventoryLines.$inferSelect;
export type InventoryMovement = typeof inventoryMovements.$inferSelect;
