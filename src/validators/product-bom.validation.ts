import { z } from "zod";

const id = z.uuid().toLowerCase();
const quantity = z.string().trim().max(200).regex(/^\d+(?:[.,]\d+)?$/).refine(v => /[1-9]/.test(v))
  .transform(v => v.replace(",", ".").replace(/^0+(?=\d)/, "").replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, ""));
const text = z.string().trim().max(1500).refine(v => !v.includes("\0")).nullable().transform(v => v || null);
const header = { outputQuantity: quantity, description: text, unitId: id };

export const bomCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("list"), productId: id, bomId: id.optional() }),
  z.strictObject({ action: z.literal("create"), productId: id, ...header }),
  z.strictObject({ action: z.literal("copy"), bomId: id }),
  z.strictObject({ action: z.literal("update"), bomId: id, ...header }),
  z.strictObject({ action: z.literal("item"), bomId: id, itemId: id.nullable(), componentId: id,
    unitId: id, quantity, notes: text, sortOrder: z.int().min(0).max(2147483647) }),
  z.strictObject({ action: z.literal("remove"), bomId: id, itemId: id }),
  z.strictObject({ action: z.literal("publish"), bomId: id }),
]);

export type BomCommand = z.infer<typeof bomCommand>;
