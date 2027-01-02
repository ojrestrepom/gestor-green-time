import { authError, authSuccess, readAuthJson, requireAuthOrigin } from "../auth/auth-http";
import { inventoryRequestLimit } from "../auth/rate-limit";
import type { SessionDb } from "../auth/session";
import { transferCommand } from "@/validators/transfer.validation";
import { transferInventory } from "../services/transfer.service";

export async function transferRequest(db:SessionDb,request:Request) {
  try {
    requireAuthOrigin(request);
    const command = transferCommand.parse(await readAuthJson(request,256*1024));
    await inventoryRequestLimit(process.env,command.action,"transfers").check(db);
    return authSuccess(await transferInventory(db,request.headers,command));
  } catch(error) {
    return authError(error);
  }
}
