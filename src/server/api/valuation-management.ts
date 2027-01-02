import { z } from "zod";
import { valueCommand } from "@/validators/inventory.validation";
import { authError, authSuccess, readAuthJson, requireAuthOrigin } from "../auth/auth-http";
import { inventoryRequestLimit } from "../auth/rate-limit";
import type { SessionDb } from "../auth/session";
import { confirmValuation, previewValuation } from "../services/valuation-management.service";

const requestSchema = z.strictObject({operation:z.enum(["preview","confirm"]),value:valueCommand});

export async function valuationRequest(db:SessionDb,request:Request) {
  try {
    requireAuthOrigin(request);
    const {operation,value} = requestSchema.parse(await readAuthJson(request));
    await inventoryRequestLimit(process.env,"valuation-"+operation).check(db);
    return operation==="preview" ? authSuccess(await previewValuation(db,request.headers,value)) :
      authSuccess(await confirmValuation(db,request.headers,value));
  } catch(error) {
    return authError(error);
  }
}
