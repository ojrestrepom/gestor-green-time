import { authError, authSuccess, readAuthJson, requireAuthOrigin } from "../auth/auth-http";
import { inventoryRequestLimit } from "../auth/rate-limit";
import type { SessionDb } from "../auth/session";
import { adjustmentCommand } from "@/validators/adjustment.validation";
import { adjustmentInventory } from "../services/adjustment.service";

export async function adjustmentRequest(db:SessionDb,request:Request) {
  try {
    requireAuthOrigin(request);
    const command = adjustmentCommand.parse(await readAuthJson(request,256*1024));
    await inventoryRequestLimit(process.env,command.action,"adjustments").check(db);
    return authSuccess(await adjustmentInventory(db,request.headers,command));
  } catch(error) {
    return authError(error);
  }
}
