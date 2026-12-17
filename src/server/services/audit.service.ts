import "server-only";

import { NodePgTransaction, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { validateAudit, type AuditInput } from "../../validators/audit.validation";
import { auditLogs } from "../models/audit-log.model";
import type * as schema from "../db/schema";

type AuditTransaction = Parameters<Parameters<NodePgDatabase<typeof schema>["transaction"]>[0]>[0];

export async function recordAudit(tx: AuditTransaction, input: AuditInput) {
  if (!(tx instanceof NodePgTransaction)) throw new TypeError("La auditoría requiere una transacción.");
  const entry = validateAudit(input);
  if (!entry) return { recorded: false } as const;

  const [result] = await tx.insert(auditLogs).values(entry)
    .returning({ id: auditLogs.id, createdAt: auditLogs.createdAt });
  return { recorded: true, ...result } as const;
}
