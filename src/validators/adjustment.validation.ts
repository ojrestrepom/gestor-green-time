import { z } from "zod";
import { draft, inputCost } from "./inventory.validation";

const id = z.uuid().toLowerCase();
const version = z.int().positive();
export const adjustmentFilters = z.object({
  search:z.string().trim().max(254).catch(""),
  status:z.enum(["DRAFT","CONFIRMED"]).optional().catch(undefined),
  type:z.enum(["ADJUSTMENT_IN","ADJUSTMENT_OUT"]).optional().catch(undefined),
  locationId:id.optional().catch(undefined),
  page:z.coerce.number().int().min(1).max(1000000).catch(1),
});
export const adjustmentCommand = z.discriminatedUnion("action",[
  z.strictObject({action:z.literal("detail"),id}),
  z.strictObject({action:z.literal("products"),search:z.string().trim().max(254),locationId:id,productId:id.optional()}),
  z.strictObject({action:z.literal("confirm"),id,version}),
  z.strictObject({action:z.literal("discard"),id,version}),
  z.strictObject({action:z.literal("save"),previous:z.strictObject({id,version}).optional(),
    correctsCode:z.string().trim().max(32).optional(),
    draft:draft.refine(d=>d.type==="ADJUSTMENT_IN" || d.type==="ADJUSTMENT_OUT"),
    costs:z.array(z.object({
      productId:id, common:inputCost.optional(),
      units:z.array(z.strictObject({position:z.int().nonnegative(),cost:inputCost})).optional(),
    })).optional(),
  }),
]);

export type AdjustmentCommand = z.infer<typeof adjustmentCommand>;
export type AdjustmentFilters = z.infer<typeof adjustmentFilters>;
