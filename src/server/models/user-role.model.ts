import { index, pgTable, primaryKey, timestamp, uuid } from "drizzle-orm/pg-core";
import { roles } from "./role.model";
import { users } from "./user.model";

export const userRoles = pgTable(
  "user_roles",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict", onUpdate: "restrict" }),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "restrict", onUpdate: "restrict" }),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).defaultNow().notNull(),
    assignedBy: uuid("assigned_by")
      .references(() => users.id, { onDelete: "restrict", onUpdate: "restrict" }),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.roleId] }),
    index("user_roles_role_id_idx").on(t.roleId),
  ],
);

export type UserRole = typeof userRoles.$inferSelect;
