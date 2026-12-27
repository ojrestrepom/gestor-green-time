import { z } from "zod";
import { capabilityKeys, initialCapabilities } from "../constants/products";

const id = z.uuid().toLowerCase();
const code = z.string().trim().regex(/^[A-Za-z0-9._-]{1,50}$/).toUpperCase();
const text = z.string().trim().refine(value => !value.includes("\0"));
const general = z.strictObject({
  name: text.min(1).max(200), description: text.max(2000).nullable().transform(value => value || null),
  categoryId: id, baseUnitId: id, isPurchasable: z.boolean(), isManufacturable: z.boolean(),
  isSellable: z.boolean(), tracksInventory: z.boolean(), requiresSerialNumber: z.boolean(),
});
const coherent = (value: z.infer<typeof general>) => !value.requiresSerialNumber || value.tracksInventory;
const filters = {
  search: text.max(254), categoryId: id.nullable(), status: z.enum(["active", "inactive", "all"]),
  capabilities: z.array(z.enum(capabilityKeys)).max(capabilityKeys.length),
};
export const exportQuery = z.strictObject({ ...filters });
export const productCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("list"), ...filters, page: z.int().positive() }),
  z.strictObject({ action: z.literal("detail"), id }),
  z.strictObject({ action: z.literal("create"), code: code.nullable(),
    input: z.preprocess(value => value && typeof value === "object" && !Array.isArray(value)
      ? { ...initialCapabilities, description: null, ...value } : value, general.refine(coherent)) }),
  z.strictObject({ action: z.literal("update"), id, input: general.refine(coherent) }),
  z.strictObject({ action: z.literal("status"), id, active: z.boolean() }),
  z.strictObject({ action: z.literal("code"), id, code }),
]);
export type ProductCommand = z.infer<typeof productCommand>;
export type Filters = z.infer<typeof exportQuery>;
