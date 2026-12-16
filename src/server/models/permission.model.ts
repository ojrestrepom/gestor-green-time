import { pgTable, text } from "drizzle-orm/pg-core";

export const permissions = pgTable("permissions", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  module: text("module").notNull(),
});

export type Permission = typeof permissions.$inferSelect;
