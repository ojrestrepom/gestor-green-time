import { authError, authSuccess, requireAuthOrigin } from "@/server/auth/auth-http";
import { db } from "@/server/db";
import { uploadFile } from "@/server/services/product-file.service";

export async function POST(request: Request) {
  try {
    requireAuthOrigin(request);
    return authSuccess(await uploadFile(db, request));
  } catch (error) {
    return authError(error);
  }
}
