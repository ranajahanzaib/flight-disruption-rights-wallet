import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("emailVerified", { mode: "boolean" })
    .notNull()
    .default(false),
  image: text("image"),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull(),
});
export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  token: text("token").notNull().unique(),
  userId: text("userId")
    .notNull()
    .references(() => user.id),
  expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
});
export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("accountId").notNull(),
  providerId: text("providerId").notNull(),
  userId: text("userId")
    .notNull()
    .references(() => user.id),
  accessToken: text("accessToken"),
  refreshToken: text("refreshToken"),
  idToken: text("idToken"),
  accessTokenExpiresAt: integer("accessTokenExpiresAt", { mode: "timestamp" }),
  refreshTokenExpiresAt: integer("refreshTokenExpiresAt", {
    mode: "timestamp",
  }),
  scope: text("scope"),
  password: text("password"),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull(),
});
export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }),
  updatedAt: integer("updatedAt", { mode: "timestamp" }),
});
export const journeys = sqliteTable("journeys", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  facts: text("facts").notNull(),
  details: text("details"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
});
export const evidence = sqliteTable("evidence", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  objectKey: text("object_key").notNull(),
  contentType: text("content_type").notNull(),
});
export const reminders = sqliteTable("reminders", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  dueAt: integer("due_at").notNull(),
  title: text("title").notNull().default("Reminder"),
  notified: integer("notified", { mode: "boolean" }).notNull().default(false),
});
export const apiKeys = sqliteTable("api_keys", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  hash: text("hash").notNull().unique(),
  label: text("label").notNull(),
  createdAt: integer("created_at").notNull(),
});
export const inboxAliases = sqliteTable("inbox_aliases", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
});
export const bookingInbox = sqliteTable("booking_inbox", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  digest: text("digest").notNull().unique(),
  extracted: text("extracted").notNull(),
  createdAt: integer("created_at").notNull(),
});
export const assessments = sqliteTable("assessments", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  journeyId: text("journey_id").notNull(),
  fingerprint: text("fingerprint").notNull().unique(),
  facts: text("facts").notNull(),
  result: text("result").notNull(),
  details: text("details"),
  createdAt: integer("created_at").notNull(),
});
export const claims = sqliteTable("claims", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  journeyId: text("journey_id").notNull().unique(),
  status: text("status").notNull(),
  letter: text("letter").notNull(),
  submittedAt: text("submitted_at"),
  claimedMinor: integer("claimed_minor"),
  acceptedMinor: integer("accepted_minor"),
  currency: text("currency"),
  assessmentId: text("assessment_id"),
});
export const claimEvents = sqliteTable("claim_events", {
  id: text("id").primaryKey(),
  claimId: text("claim_id").notNull(),
  status: text("status").notNull(),
  note: text("note").notNull(),
  createdAt: integer("created_at").notNull(),
});
export const notifications = sqliteTable("notifications", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  reminderId: text("reminder_id").notNull().unique(),
  createdAt: integer("created_at").notNull(),
  read: integer("read", { mode: "boolean" }).notNull().default(false),
});
export const observations = sqliteTable("flight_observations", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  journeyId: text("journey_id").notNull(),
  source: text("source").notNull(),
  observedAt: text("observed_at").notNull(),
  payload: text("payload").notNull(),
});
export const expenses = sqliteTable("expenses", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  journeyId: text("journey_id").notNull(),
  category: text("category").notNull(),
  amountMinor: integer("amount_minor").notNull(),
  currency: text("currency").notNull(),
  date: text("date").notNull(),
  status: text("status").notNull(),
  reason: text("reason").notNull(),
  receiptId: text("receipt_id"),
});
