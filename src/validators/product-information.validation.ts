import { z } from "zod";

const id = z.uuid().toLowerCase();
const decimal = z.string().trim().max(200).regex(/^\d+(?:[.,]\d+)?$/)
  .transform(value => value.replace(",", ".").replace(/^0+(?=\d)/, "").replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, ""));
const text = z.string().trim().min(1).refine(v => !v.includes("\0"));
const specification = z.strictObject({
  name: text.max(200), value: text.max(1500), unit: text.max(100).nullable(),
  sortOrder: z.int().min(0).max(2147483647),
});
const price = z.strictObject({
  referenceSalePrice: decimal, saleCurrencyId: id, salePriceIncludesTax: z.boolean(),
});
export const informationCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("minimum"), id, baseUnitId: id, minimumStock: decimal.nullable() }),
  z.strictObject({ action: z.literal("price"), id, baseUnitId: id, price: price.nullable() }),
  z.strictObject({ action: z.literal("specification"), id, specificationId: id.nullable(), input: specification }),
  z.strictObject({ action: z.literal("remove-specification"), id, specificationId: id }),
  z.strictObject({ action: z.literal("primary"), id, fileId: id }),
  z.strictObject({ action: z.literal("remove-file"), id, fileId: id }),
]);
export type InformationCommand = z.infer<typeof informationCommand>;
