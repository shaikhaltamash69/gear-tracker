import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  numeric,
  pgEnum,
  pgSchema,
  pgSequence,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const neonAuth = pgSchema("neon_auth");
const authUsers = neonAuth.table("user", { id: uuid("id").primaryKey() });

export const userRole = pgEnum("user_role", ["admin", "staff"]);
export const itemStatus = pgEnum("item_status", ["available", "out", "maintenance", "lost", "retired"]);
export const jobStatus = pgEnum("job_status", ["draft", "out", "closed"]);
export const jobItemStatus = pgEnum("job_item_status", ["out", "returned", "missing"]);
export const itemCondition = pgEnum("item_condition", ["ok", "damaged"]);
export const scanAction = pgEnum("scan_action", ["check_out", "check_in", "mark_missing", "mark_damaged", "lookup"]);
export const scanMethod = pgEnum("scan_method", ["qr", "nfc", "barcode", "manual"]);

export const assetTagSeq = pgSequence("asset_tag_seq", { startWith: 1 });
export const kitTagSeq = pgSequence("kit_tag_seq", { startWith: 1 });

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey().references(() => authUsers.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(),
  role: userRole("role").notNull().default("staff"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  active: boolean("active").notNull().default(true),
});

export const kits = pgTable("kits", {
  id: uuid("id").primaryKey().defaultRandom(),
  kitTag: text("kit_tag").notNull().unique().default(sql`'KIT-' || lpad(nextval('kit_tag_seq')::text, 4, '0')`),
  name: text("name").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const items = pgTable("items", {
  id: uuid("id").primaryKey().defaultRandom(),
  assetTag: text("asset_tag").notNull().unique().default(sql`'GR-' || lpad(nextval('asset_tag_seq')::text, 6, '0')`),
  name: text("name").notNull(),
  brand: text("brand"),
  model: text("model"),
  serialNumber: text("serial_number"),
  category: text("category"),
  kitId: uuid("kit_id").references(() => kits.id, { onDelete: "set null" }),
  status: itemStatus("status").notNull().default("available"),
  replacementValue: numeric("replacement_value", { precision: 12, scale: 2 }),
  nfcUid: text("nfc_uid").unique(),
  photoPath: text("photo_path"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("items_kit_id_idx").on(table.kitId),
  index("items_serial_number_idx").on(table.serialNumber),
]);

export const clients = pgTable("clients", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  phone: text("phone"),
  email: text("email"),
  gstNumber: text("gst_number"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const jobs = pgTable("jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id").notNull().references(() => clients.id),
  shootName: text("shoot_name").notNull(),
  location: text("location"),
  collectedByName: text("collected_by_name").notNull(),
  collectedByPhone: text("collected_by_phone").notNull(),
  outAt: timestamp("out_at", { withTimezone: true }),
  dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
  status: jobStatus("status").notNull().default("draft"),
  createdBy: uuid("created_by").references(() => profiles.id),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("jobs_status_due_at_idx").on(table.status, table.dueAt),
  index("jobs_client_id_idx").on(table.clientId),
]);

export const jobItems = pgTable("job_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  jobId: uuid("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  itemId: uuid("item_id").notNull().references(() => items.id),
  status: jobItemStatus("status").notNull().default("out"),
  outAt: timestamp("out_at", { withTimezone: true }).notNull().defaultNow(),
  outBy: uuid("out_by").references(() => profiles.id),
  returnedAt: timestamp("returned_at", { withTimezone: true }),
  returnedBy: uuid("returned_by").references(() => profiles.id),
  conditionIn: itemCondition("condition_in"),
  notes: text("notes"),
  photoPaths: text("photo_paths").array().notNull().default(sql`'{}'::text[]`),
}, (table) => [
  uniqueIndex("one_open_job_per_item").on(table.itemId).where(sql`${table.status} = 'out'`),
  index("job_items_job_id_idx").on(table.jobId),
]);

export const scanLog = pgTable("scan_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientEventId: uuid("client_event_id").notNull(),
  itemId: uuid("item_id").references(() => items.id),
  jobId: uuid("job_id").references(() => jobs.id),
  action: scanAction("action").notNull(),
  method: scanMethod("method").notNull(),
  userId: uuid("user_id").references(() => profiles.id),
  scannedAt: timestamp("scanned_at", { withTimezone: true }).notNull(),
  syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
  note: text("note"),
}, (table) => [
  uniqueIndex("scan_log_client_event_item_key").on(table.clientEventId, table.itemId),
  index("scan_log_item_scanned_at_idx").on(table.itemId, table.scannedAt.desc()),
  index("scan_log_job_id_idx").on(table.jobId),
]);
