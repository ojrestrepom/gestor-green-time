import { apiSuccess } from "@/server/api/api-response";
import { authError, readAuthJson, requireAuthOrigin } from "@/server/auth/auth-http";
import { db } from "@/server/db";
import { manageUsers } from "@/server/services/user-admin.service";

export async function POST(request: Request) {
  try {
    requireAuthOrigin(request);
    const result = await manageUsers(db, request.headers, await readAuthJson(request));
    const response = apiSuccess(result, "temporaryPassword" in result && "roleIds" in result ? 201 : 200);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return authError(error);
  }
}
