import { db } from "@/server/db";
import { inventoryExport } from "@/server/api/inventory-export";

export function POST(request:Request) {
  return inventoryExport(db,request);
}
