import { authError, readAuthJson, requireAuthOrigin } from "@/server/auth/auth-http";
import { db } from "@/server/db";
import { exportProducts } from "@/server/services/product.service";

export async function POST(request: Request) {
  try {
    requireAuthOrigin(request);
    const csv = await exportProducts(db, request.headers, await readAuthJson(request));
    return new Response(csv, { headers: {
      "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="productos.csv"',
      "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) {
    return authError(error);
  }
}
