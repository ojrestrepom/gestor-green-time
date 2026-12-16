import { index, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { permissions } from "./permission.model";
import { roles } from "./role.model";
import { users } from "./user.model";

export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "restrict", onUpdate: "restrict" }),
    permissionCode: text("permission_code")
      .notNull()
      .references(() => permissions.code, { onDelete: "restrict", onUpdate: "restrict" }),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).defaultNow().notNull(),
    assignedBy: uuid("assigned_by")
      .references(() => users.id, { onDelete: "restrict", onUpdate: "restrict" }),
  },
  (t) => [
    primaryKey({ columns: [t.roleId, t.permissionCode] }),
    index("role_permissions_permission_code_idx").on(t.permissionCode),
  ],
);

export type RolePermission = typeof rolePermissions.$inferSelect;
