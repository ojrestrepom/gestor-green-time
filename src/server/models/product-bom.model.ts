import { sql } from "drizzle-orm";
import { boolean, check, index, integer, numeric, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { unitsOfMeasure } from "./catalog.model";
import { products } from "./product.model";
import { users } from "./user.model";

function common() {
  return {
    id: uuid("id").defaultRandom().primaryKey(),
    unitId: uuid("unit_id").references(() => unitsOfMeasure.id, { onDelete: "restrict" }),
    unitCode: text("unit_code"), unitName: text("unit_name"), unitSymbol: text("unit_symbol"),
    unitMagnitude: text("unit_magnitude"), unitAllowsFractions: boolean("unit_allows_fractions"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
    createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
    updatedBy: uuid("updated_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  };
}

export const productBoms = pgTable("product_boms", {
  ...common(),
  productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
  version: integer("version").notNull(),
  outputQuantity: numeric("output_quantity").notNull(),
  description: text("description"),
  status: text("status", { enum: ["DRAFT", "ACTIVE", "ARCHIVED"] }).notNull().default("DRAFT"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  publishedBy: uuid("published_by").references(() => users.id, { onDelete: "restrict" }),
}, t => [
  unique("bom_version").on(t.productId, t.version),
  uniqueIndex("bom_draft").on(t.productId).where(sql`${t.status} = 'DRAFT'`),
  uniqueIndex("bom_active").on(t.productId).where(sql`${t.status} = 'ACTIVE'`),
  check("bom_version_positive", sql`${t.version} > 0`),
  check("bom_output_positive", sql`${t.outputQuantity} > 0 and ${t.outputQuantity} < 'Infinity'::numeric`),
  check("bom_publication", sql`num_nonnulls(${t.publishedAt}, ${t.publishedBy}, ${t.unitId}, ${t.unitCode},
    ${t.unitName}, ${t.unitSymbol}, ${t.unitMagnitude}, ${t.unitAllowsFractions}) =
    case when ${t.status} = 'DRAFT' then 0 when ${t.status} in ('ACTIVE','ARCHIVED') then 8 else -1 end`),
]);

export const productBomItems = pgTable("product_bom_items", {
  ...common(),
  bomId: uuid("bom_id").notNull().references(() => productBoms.id, { onDelete: "restrict" }),
  componentId: uuid("component_id").notNull().references(() => products.id, { onDelete: "restrict" }),
  quantity: numeric("quantity").notNull(),
  notes: text("notes"),
  sortOrder: integer("sort_order").notNull(),
}, t => [
  unique("bom_component").on(t.bomId, t.componentId),
  index("bom_item_component").on(t.componentId),
  index("bom_item_order").on(t.bomId, t.sortOrder, t.id),
  check("bom_quantity_positive", sql`${t.quantity} > 0 and ${t.quantity} < 'Infinity'::numeric`),
  check("bom_item_snapshot", sql`num_nonnulls(${t.unitId}, ${t.unitCode}, ${t.unitName},
    ${t.unitSymbol}, ${t.unitMagnitude}, ${t.unitAllowsFractions}) in (0, 6)`),
]);
