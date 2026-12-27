import { authError, authSuccess, readAuthJson, requireAuthOrigin } from "@/server/auth/auth-http";
import { db } from "@/server/db";
import { manageBoms } from "@/server/services/product-bom.service";

export async function POST(request: Request) {
  try {
    requireAuthOrigin(request);
    return authSuccess(await manageBoms(db, request.headers, await readAuthJson(request)));
  } catch (error) {
    return authError(error);
  }
}
