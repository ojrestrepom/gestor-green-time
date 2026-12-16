import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  pgTable,
  text,
  timestamp,
  type AnyPgColumn,
  uuid,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    phone: text("phone"),
    jobTitle: text("job_title"),
    isActive: boolean("is_active").default(false).notNull(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    mustChangePassword: boolean("must_change_password").default(true).notNull(),
    temporaryPasswordExpiresAt: timestamp("temporary_password_expires_at", { withTimezone: true }),
    createdBy: uuid("created_by")
      .references((): AnyPgColumn => users.id, { onDelete: "restrict", onUpdate: "restrict" }),
    updatedBy: uuid("updated_by")
      .references((): AnyPgColumn => users.id, { onDelete: "restrict", onUpdate: "restrict" }),
  },
  (t) => [
    check(
      "users_email_normalized",
      sql`${t.email} = lower(${t.email}) AND ${t.email} !~ '^[[:space:]]|[[:space:]]$'`,
    ),
    check("users_name_derived", sql`${t.name} = ${t.firstName} || ' ' || ${t.lastName}`),
  ],
);

export type User = typeof users.$inferSelect;
