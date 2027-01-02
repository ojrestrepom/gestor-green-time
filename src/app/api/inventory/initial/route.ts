import { db } from "@/server/db";
import { initialRequest } from "@/server/api/initial-inventory";

export async function POST(request: Request) {
  return initialRequest(db, request);
}
