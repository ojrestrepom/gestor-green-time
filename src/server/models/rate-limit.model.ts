import { bigint, integer, pgTable, text, uuid } from "drizzle-orm/pg-core";

export const rateLimits = pgTable("rate_limits", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export type RateLimit = typeof rateLimits.$inferSelect;
