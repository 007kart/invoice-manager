import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { EXPENSE_CATEGORIES, EXPENSE_STATUSES, INVOICE_STATUSES, ROLES } from "../../lib/constants";

export const roleEnum = pgEnum("role", ROLES);
export const invoiceStatusEnum = pgEnum("invoice_status", INVOICE_STATUSES);
export const expenseStatusEnum = pgEnum("expense_status", EXPENSE_STATUSES);
export const expenseCategoryEnum = pgEnum("expense_category", EXPENSE_CATEGORIES);

const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const money = (name) => bigint(name, { mode: "number" }).notNull();

/**
 * Multi-tenancy: every table below except `organizations` has an `org_id`, and every query in
 * src/server/services filters on it. A tenant never sees another tenant's rows.
 */
export const organizations = pgTable("organizations", {
  id: id(),
  name: text("name").notNull(),
  address: text("address"),
  taxId: text("tax_id"),
  currency: text("currency").notNull().default("INR"),
  invoicePrefix: text("invoice_prefix").notNull().default("INV"),
  /** Next invoice sequence number; handed out atomically when an invoice is sent. */
  nextInvoiceNumber: integer("next_invoice_number").notNull().default(1),
  createdAt: createdAt(),
});

export const users = pgTable(
  "users",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: roleEnum("role").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_email_unique").on(t.email), index("users_org_idx").on(t.orgId)],
);

export const customers = pgTable(
  "customers",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email"),
    address: text("address"),
    taxId: text("tax_id"),
    createdAt: createdAt(),
  },
  (t) => [index("customers_org_idx").on(t.orgId, t.name)],
);

export const invoices = pgTable(
  "invoices",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    /** Null while the invoice is a draft; assigned (gap-free) when it is sent. */
    number: text("number"),
    status: invoiceStatusEnum("status").notNull().default("draft"),
    issueDate: date("issue_date", { mode: "string" }).notNull(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    notes: text("notes"),
    currency: text("currency").notNull(),
    subtotalMinor: money("subtotal_minor"),
    taxMinor: money("tax_minor"),
    totalMinor: money("total_minor"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("invoices_org_number_unique").on(t.orgId, t.number),
    check("invoices_total_matches", sql`${t.totalMinor} = ${t.subtotalMinor} + ${t.taxMinor}`),
    check("invoices_due_after_issue", sql`${t.dueDate} >= ${t.issueDate}`),
    check("invoices_sent_has_number", sql`${t.status} = 'draft' OR ${t.number} IS NOT NULL`),
    index("invoices_org_status_idx").on(t.orgId, t.status),
    index("invoices_org_issue_idx").on(t.orgId, t.issueDate),
  ],
);

export const invoiceItems = pgTable(
  "invoice_items",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    description: text("description").notNull(),
    quantity: integer("quantity").notNull(),
    unitPriceMinor: money("unit_price_minor"),
    /** Tax rate in basis points: 1800 means 18%. */
    taxRateBps: integer("tax_rate_bps").notNull().default(0),
  },
  (t) => [
    index("invoice_items_invoice_idx").on(t.invoiceId, t.position),
    check("invoice_items_quantity_positive", sql`${t.quantity} > 0`),
    check("invoice_items_price_not_negative", sql`${t.unitPriceMinor} >= 0`),
    check("invoice_items_tax_rate_range", sql`${t.taxRateBps} BETWEEN 0 AND 10000`),
  ],
);

export const expenses = pgTable(
  "expenses",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    submittedBy: uuid("submitted_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    description: text("description").notNull(),
    vendor: text("vendor"),
    category: expenseCategoryEnum("category").notNull(),
    amountMinor: money("amount_minor"),
    expenseDate: date("expense_date", { mode: "string" }).notNull(),
    status: expenseStatusEnum("status").notNull().default("pending"),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: text("review_note"),
    createdAt: createdAt(),
  },
  (t) => [
    check("expenses_amount_positive", sql`${t.amountMinor} > 0`),
    index("expenses_org_status_idx").on(t.orgId, t.status),
    index("expenses_org_date_idx").on(t.orgId, t.expenseDate),
  ],
);

/** Who did what, newest first on the dashboard. */
export const activityLog = pgTable(
  "activity_log",
  {
    id: id(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id"),
    detail: jsonb("detail"),
    createdAt: createdAt(),
  },
  (t) => [index("activity_org_created_idx").on(t.orgId, t.createdAt)],
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    email: text("email").notNull(),
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_attempts_email_idx").on(t.email, t.attemptedAt)],
);
