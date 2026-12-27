import { authError, rejectCrossSite } from "@/server/auth/auth-http";
import { db } from "@/server/db";
import { serveFile } from "@/server/services/product-file.service";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    rejectCrossSite(request);
    return await serveFile(db, request, (await params).id);
  } catch (error) {
    return authError(error);
  }
}
