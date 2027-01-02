import { db } from "@/server/db";
import { valuationRequest } from "@/server/api/valuation-management";

export function POST(request:Request) {
  return valuationRequest(db,request);
}
