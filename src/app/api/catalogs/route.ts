import { apiSuccess } from "@/server/api/api-response";
import { authError, readAuthJson, requireAuthOrigin } from "@/server/auth/auth-http";
import { db } from "@/server/db";
import { manageCatalogs } from "@/server/services/catalog.service";

export async function POST(request: Request) {
  try {
    requireAuthOrigin(request);
    const result = await manageCatalogs(db, request.headers, await readAuthJson(request));
    const response = apiSuccess(result, "created" in result && result.created ? 201 : 200);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return authError(error);
  }
}
