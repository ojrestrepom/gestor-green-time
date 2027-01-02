import { db } from "@/server/db";
import { adjustmentRequest } from "@/server/api/adjustment";

export function POST(request:Request) {
  return adjustmentRequest(db,request);
}
