import { z } from "zod";
import { amount } from "./inventory.validation";

const id = z.uuid().toLowerCase();
const version = z.int().positive();
export const transferFilters = z.object({
  search:z.string().trim().max(254).catch(""),
  status:z.enum(["DRAFT","CONFIRMED"]).optional().catch(undefined),
  origin:id.optional().catch(undefined),
  destination:id.optional().catch(undefined),
  page:z.coerce.number().int().min(1).max(1000000).catch(1),
});
const draft = z.strictObject({
  locationId:id, destinationId:id,
  notes:z.string().trim().max(4000),
  lines:z.array(z.strictObject({
    productId:id,unitId:id,quantity:amount,units:z.array(z.strictObject({unitId:id})),
  })).min(1),
}).refine(d=>d.locationId!==d.destinationId,"Selecciona ubicaciones distintas para origen y destino.");
export const transferCommand = z.discriminatedUnion("action",[
  z.strictObject({action:z.literal("detail"),id}),
  z.strictObject({action:z.literal("products"),locationId:id,search:z.string().trim().max(254),productId:id.optional()}),
  z.strictObject({action:z.literal("save"),previous:z.strictObject({id,version}).optional(),draft}),
  z.strictObject({action:z.literal("confirm"),id,version}),
  z.strictObject({action:z.literal("discard"),id,version}),
]);
export type TransferCommand = z.infer<typeof transferCommand>;
export type TransferFilters = z.infer<typeof transferFilters>;
