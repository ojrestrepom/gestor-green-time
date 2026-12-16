import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./user.model";

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: uuid("actor_id")
      .references(() => users.id, { onDelete: "restrict", onUpdate: "restrict" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    previousValues: jsonb("previous_values"),
    newValues: jsonb("new_values"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("audit_logs_entity_type_entity_id_created_at_idx").on(t.entityType, t.entityId, t.createdAt),
    index("audit_logs_actor_id_created_at_idx").on(t.actorId, t.createdAt),
  ],
);

export type AuditLog = typeof auditLogs.$inferSelect;
