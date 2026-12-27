import { authError, authSuccess, readAuthJson, requireAuthOrigin } from "@/server/auth/auth-http";
import { db } from "@/server/db";
import { saveInformation } from "@/server/services/product-information.service";

export async function POST(request: Request) {
  try {
    requireAuthOrigin(request);
    await saveInformation(db, request.headers, await readAuthJson(request));
    return authSuccess({ saved: true });
  } catch (error) {
    return authError(error);
  }
}
