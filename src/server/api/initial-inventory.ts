import { authError, authSuccess, readAuthJson, requireAuthOrigin } from "../auth/auth-http";
import { inventoryRequestLimit } from "../auth/rate-limit";
import type { SessionDb } from "../auth/session";
import { initialCommand } from "../../validators/initial-inventory.validation";
import { initialInventory } from "../services/initial-inventory.service";

export async function initialRequest(db:SessionDb,request:Request) {
  try {
    requireAuthOrigin(request);
    const command = initialCommand.parse(await readAuthJson(request,256*1024));
    await inventoryRequestLimit(process.env,command.action).check(db);
    return authSuccess(await initialInventory(db,request.headers,command));
  } catch (error) {
    return authError(error);
  }
}
