import { db } from "@/server/db";
import { transferRequest } from "@/server/api/transfer";

export function POST(request:Request) {
  return transferRequest(db,request);
}
