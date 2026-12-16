import { pgEnum, pgSchema, pgTable, text, timestamp, uuid, boolean } from "drizzle-orm/pg-core";

const neonAuth = pgSchema("neon_auth");
const authUsers = neonAuth.table("user", {
  id: uuid("id").primaryKey(),
});

export const userRole = pgEnum("user_role", ["admin", "staff"]);

export const profiles = pgTable("profiles", {
  id: uuid("id")
    .primaryKey()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(),
  role: userRole("role").notNull().default("staff"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
