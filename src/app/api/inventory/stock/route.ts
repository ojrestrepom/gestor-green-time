import { authError, authSuccess, readAuthJson, requireAuthOrigin } from "@/server/auth/auth-http";
import { db } from "@/server/db";
import { readValuation, valuationQuery } from "@/server/services/inventory-valuation-query.service";
import { readStock, stockQuery } from "@/server/services/stock-query.service";
import { inventoryRequestLimit } from "@/server/auth/rate-limit";
import { z } from "zod";

export async function POST(request: Request) {
  try {
    requireAuthOrigin(request);
    const {product,economic} = z.strictObject({product:z.uuid(),economic:z.literal(true).optional()}).parse(await readAuthJson(request));
    await inventoryRequestLimit(process.env,"stock").check(db);
    if (economic) return authSuccess(await readValuation(db,request.headers,valuationQuery.parse({product})));
    return authSuccess(await readStock(db,request.headers,stockQuery.parse({product})));
  } catch (error) {
    return authError(error);
  }
}
