import { sql } from "drizzle-orm";
import { bigint, integer, numeric, boolean, check, foreignKey, index, pgTable, text, timestamp, unique, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { users } from "./user.model";
import { currencies, productCategories, unitsOfMeasure } from "./catalog.model";

export const productCodes = pgTable("product_codes", {
  code: text("code").primaryKey(),
  productId: uuid("product_id").notNull().references((): AnyPgColumn => products.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
}, t => [
  unique("product_code_owner").on(t.productId, t.code),
  check("product_code_format", sql`${t.code} collate "C" ~ '^[A-Z0-9._-]{1,50}$'`),
]);

export const products = pgTable("products", {
  id: uuid("id").defaultRandom().primaryKey(),
  minimumStock: numeric("minimum_stock"),
  referenceSalePrice: numeric("reference_sale_price"),
  saleCurrencyId: uuid("sale_currency_id").references(() => currencies.id, { onDelete: "restrict" }),
  salePriceIncludesTax: boolean("sale_price_includes_tax"),
  currentCode: text("current_code").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  categoryId: uuid("category_id").notNull().references(() => productCategories.id, { onDelete: "restrict" }),
  baseUnitId: uuid("base_unit_id").notNull().references(() => unitsOfMeasure.id, { onDelete: "restrict" }),
  isActive: boolean("is_active").notNull().default(true),
  isPurchasable: boolean("is_purchasable").notNull().default(false),
  isManufacturable: boolean("is_manufacturable").notNull().default(false),
  isSellable: boolean("is_sellable").notNull().default(false),
  tracksInventory: boolean("tracks_inventory").notNull().default(true),
  requiresSerialNumber: boolean("requires_serial_number").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  updatedBy: uuid("updated_by").notNull().references(() => users.id, { onDelete: "restrict" }),
}, t => [
  // La migración difiere esta FK hasta el COMMIT para permitir el alta con su primera reserva.
  foreignKey({ name: "product_current_code", columns: [t.id, t.currentCode],
    foreignColumns: [productCodes.productId, productCodes.code] }),
  check("product_name", sql`char_length(btrim(${t.name})) between 1 and 200`),
  check("product_description", sql`char_length(${t.description}) <= 2000`),
  check("product_serial", sql`not ${t.requiresSerialNumber} or ${t.tracksInventory}`),
  index("products_category_name").on(t.categoryId, t.name, t.id),
  index("products_name").on(t.name, t.id),
  index("products_unit").on(t.baseUnitId),
  index("products_currency").on(t.saleCurrencyId),
  check("product_price_complete", sql`num_nonnulls(${t.referenceSalePrice}, ${t.saleCurrencyId}, ${t.salePriceIncludesTax}) in (0, 3)`),
  check("product_price_valid", sql`${t.referenceSalePrice} >= 0 and ${t.referenceSalePrice} < 'Infinity'::numeric`),
  check("product_minimum_valid", sql`${t.minimumStock} >= 0 and ${t.minimumStock} < 'Infinity'::numeric`),
]);

function childColumns() {
  return {
    id: uuid("id").defaultRandom().primaryKey(),
    productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
    createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
    updatedBy: uuid("updated_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  };
}

export const productSpecifications = pgTable("product_specifications", {
  ...childColumns(), name: text("name").notNull(), value: text("value").notNull(),
  unit: text("unit"), sortOrder: integer("sort_order").notNull(),
}, t => [
  check("specification_text", sql`btrim(${t.name}) <> '' and btrim(${t.value}) <> ''`),
  index("specifications_order").on(t.productId, t.sortOrder, t.id),
]);

export const productFiles = pgTable("product_files", {
  ...childColumns(), kind: text("kind").notNull(), originalName: text("original_name").notNull(),
  storageKey: uuid("storage_key").notNull().unique(), mediaType: text("media_type").notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
  isPrimary: boolean("is_primary").default(false).notNull(),
}, t => [
  check("file_content", sql`(${t.kind} = 'IMAGE' and ${t.mediaType} in ('image/jpeg','image/png','image/webp'))
    or (${t.kind} = 'DOCUMENT' and ${t.mediaType} = 'application/pdf' and not ${t.isPrimary})`),
  check("file_size", sql`${t.sizeBytes} > 0`),
  index("files_product").on(t.productId),
  uniqueIndex("files_primary").on(t.productId).where(sql`${t.isPrimary}`),
]);
