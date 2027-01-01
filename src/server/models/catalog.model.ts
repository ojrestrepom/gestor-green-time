import { sql } from "drizzle-orm";
import { boolean, check, index, pgTable, smallint, text, timestamp, uniqueIndex, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { users } from "./user.model";

function common() {
  return {
    id: uuid("id").defaultRandom().primaryKey(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date()),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "restrict" }),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "restrict" }),
  };
}

function constraints(table: string, t: { code: AnyPgColumn; name: AnyPgColumn }, local = false) {
  return [
    check(table + "_text", sql`btrim(${t.code}) <> '' and btrim(${t.name}) <> ''`),
    ...local ? [] : [uniqueIndex(table + "_code").on(sql`upper(${t.code})`)],
  ];
}

export const unitsOfMeasure = pgTable("units_of_measure", {
  ...common(), symbol: text("symbol").notNull(), magnitude: text("magnitude").notNull(),
  allowsFractions: boolean("allows_fractions").notNull(), seedKey: text("seed_key").unique(),
}, t => [
  ...constraints("units_of_measure", t),
  check("unit_magnitude", sql`${t.magnitude} in ('COUNT','MASS','LENGTH','AREA','VOLUME','TIME','OTHER')`),
  check("unit_symbol", sql`btrim(${t.symbol}) <> ''`),
]);

function hierarchy(table: string) {
  const categories = pgTable(table, {
    ...common(),
    parentId: uuid("parent_id").references((): AnyPgColumn => categories.id, { onDelete: "restrict" }),
  }, t => [
    ...constraints(table, t), index(table + "_parent").on(t.parentId),
    check(table + "_not_self", sql`${t.id} <> ${t.parentId}`),
  ]);
  return categories;
}

export const productCategories = hierarchy("product_categories");
export const expenseCategories = hierarchy("expense_categories");
export const supplierCategories = pgTable("supplier_categories", common(), t => constraints("supplier_categories", t));

export const warehouses = pgTable("warehouses", {
  ...common(), description: text("description"), kind: text("kind").notNull(),
}, t => [...constraints("warehouses", t), check("warehouse_kind", sql`${t.kind} in ('PHYSICAL','VIRTUAL')`)]);

export const warehouseLocations = pgTable("warehouse_locations", {
  ...common(), description: text("description"), warehouseId: uuid("warehouse_id").notNull().references(() => warehouses.id, { onDelete: "restrict" }),
  isGeneral: boolean("is_general").notNull().default(false),
}, t => [
  ...constraints("warehouse_locations", t, true),
  uniqueIndex("location_code").on(t.warehouseId, sql`upper(${t.code})`),
  uniqueIndex("location_general").on(t.warehouseId).where(sql`${t.isGeneral}`),
]);

export const currencies = pgTable("currencies", {
  ...common(), symbol: text("symbol").notNull(), decimalPlaces: smallint("decimal_places").notNull(),
  isBase: boolean("is_base").notNull().default(false), seedKey: text("seed_key").unique(),
}, t => [
  ...constraints("currencies", t),
  check("currency_format", sql`${t.code} ~ '^[A-Z]{3}$' and btrim(${t.symbol}) <> '' and ${t.decimalPlaces} >= 0`),
  check("currency_base_active", sql`not ${t.isBase} or ${t.isActive}`),
  uniqueIndex("currency_base").on(t.isBase).where(sql`${t.isBase}`),
]);
