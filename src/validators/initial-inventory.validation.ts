import { z } from "zod";
import { amount, initialCost, serialNumber } from "./inventory.validation";

const id = z.uuid().toLowerCase();
const text = z.string().trim().refine(t=>!t.includes("\0"));
const version = z.int().positive();
const search = text.max(254);
const row = z.strictObject({
  productId:id, unitId:id, quantity:amount, cost:initialCost.optional(),
  serials:z.array(z.strictObject({serialNumber, notes:text.optional(), cost:initialCost.optional()})),
});
export const initialCommand = z.discriminatedUnion("action",[
  z.strictObject({action:z.literal("list"),page:z.int().min(1).max(100000000),search,
    status:z.enum(["DRAFT","CONFIRMED"]).optional(),warehouseId:id.optional(),locationId:id.optional(),
    from:z.iso.date().optional(),to:z.iso.date().optional()}),
  z.strictObject({action:z.literal("products"),search, page:z.int().positive().max(100000000)}),
  z.strictObject({action:z.literal("detail"),id:id.optional()}),
  z.strictObject({action:z.literal("save"),previous:z.strictObject({id,version}).optional(),
    locationId:id,countedOn:z.iso.date(),notes:text,lines:z.array(row).min(1)}),
  z.strictObject({action:z.literal("confirm"),id,version}),
  z.strictObject({action:z.literal("discard"),id,version}),
]);

export type InitialCommand = z.infer<typeof initialCommand>;
export type InitialCost = z.infer<typeof initialCost>;
export type InitialRow = z.infer<typeof row>;
