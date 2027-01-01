import { z } from "zod";
import { groups, magnitudes } from "../constants/catalogs";

const text = z.string().trim().min(1).max(200).refine(value => !value.includes("\0"));
const common = { code: text, name: text };
const storage = { ...common, description: z.string().trim().max(2000).refine(v => !v.includes("\0"))
  .transform(v => v || null).nullable().optional() };
const category = z.strictObject({ ...common, parentId: z.uuid().toLowerCase().nullable() });
const iso = new Set<string>(Intl.supportedValuesOf("currency"));
export const fields = {
  "product-categories": category,
  "expense-categories": category,
  "supplier-categories": z.strictObject(common),
  warehouses: z.strictObject({ ...storage, kind: z.enum(["PHYSICAL", "VIRTUAL"]) }),
  locations: z.strictObject(storage),
  "units-of-measure": z.strictObject({
    ...common, symbol: text, magnitude: z.enum(Object.keys(magnitudes)), allowsFractions: z.boolean(),
  }),
  currencies: z.strictObject({
    ...common, code: z.string().trim().regex(/^[a-zA-Z]{3}$/).toUpperCase().refine(code => iso.has(code)),
    symbol: text, decimalPlaces: z.int().min(0).max(32767),
  }),
};

const id = z.uuid().toLowerCase();
const scope = { catalog: z.enum([...Object.keys(groups) as (keyof typeof groups)[], "locations"] as const), warehouseId: id.optional() };
export const catalogCommand = z.discriminatedUnion("action", [
  z.strictObject({ ...scope, action: z.literal("list"), page: z.int().positive(), search: z.string().trim().max(254),
    status: z.enum(["active", "inactive", "all"]) }),
  z.strictObject({ ...scope, action: z.literal("create"), input: z.record(z.string(), z.unknown()) }),
  z.strictObject({ ...scope, action: z.literal("update"), id, input: z.record(z.string(), z.unknown()) }),
  z.strictObject({ ...scope, action: z.literal("status"), id, active: z.boolean() }),
  z.strictObject({ action: z.literal("base"), catalog: z.literal("currencies"), id, warehouseId: z.never().optional() }),
]).refine(c => (c.catalog === "locations") === !!c.warehouseId);

export type CatalogCommand = z.infer<typeof catalogCommand>;
