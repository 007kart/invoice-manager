import { and, asc, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { PAGE_SIZE } from "@/lib/constants";
import { calculateTotals } from "@/lib/money";
import { canTransitionInvoice, isInvoiceEditable } from "@/lib/workflow";
import { db } from "../db";
import { customers, invoiceItems, invoices, organizations } from "../db/schema";
import { ServiceError } from "../errors";
import { logActivity } from "./activity";
import { assertCan, assertUuid, likePattern, pageOf, pageResult } from "./common";

const listColumns = {
  id: invoices.id,
  number: invoices.number,
  status: invoices.status,
  issueDate: invoices.issueDate,
  dueDate: invoices.dueDate,
  currency: invoices.currency,
  totalMinor: invoices.totalMinor,
  customerId: invoices.customerId,
  customerName: customers.name,
};

export function formatInvoiceNumber(prefix, sequence) {
  return `${prefix}-${String(sequence).padStart(4, "0")}`;
}

export async function listInvoices(ctx, { status, search = "", page = 1 } = {}) {
  const term = search.trim();
  const where = and(
    eq(invoices.orgId, ctx.orgId),
    status ? eq(invoices.status, status) : undefined,
    term ? or(ilike(invoices.number, likePattern(term)), ilike(customers.name, likePattern(term))) : undefined,
  );
  const current = pageOf(page);
  const [{ n }] = await db
    .select({ n: count() })
    .from(invoices)
    .innerJoin(customers, eq(customers.id, invoices.customerId))
    .where(where);
  const rows = await db
    .select(listColumns)
    .from(invoices)
    .innerJoin(customers, eq(customers.id, invoices.customerId))
    .where(where)
    .orderBy(desc(invoices.issueDate), desc(invoices.createdAt), desc(invoices.id))
    .limit(PAGE_SIZE)
    .offset((current - 1) * PAGE_SIZE);
  return pageResult(rows, n, current, PAGE_SIZE);
}

/** Counts per status for the filter tabs. */
export async function invoiceStatusCounts(ctx) {
  const rows = await db
    .select({ status: invoices.status, n: count() })
    .from(invoices)
    .where(eq(invoices.orgId, ctx.orgId))
    .groupBy(invoices.status);
  const counts = { draft: 0, sent: 0, paid: 0, void: 0 };
  for (const r of rows) counts[r.status] = r.n;
  return counts;
}

/** An invoice with its customer, the issuing company and its line items. */
export async function getInvoice(ctx, id) {
  assertUuid(id, "Invoice not found.");
  const [row] = await db
    .select({
      invoice: invoices,
      customer: customers,
      org: {
        name: organizations.name,
        address: organizations.address,
        taxId: organizations.taxId,
      },
    })
    .from(invoices)
    .innerJoin(customers, eq(customers.id, invoices.customerId))
    .innerJoin(organizations, eq(organizations.id, invoices.orgId))
    .where(and(eq(invoices.id, id), eq(invoices.orgId, ctx.orgId)))
    .limit(1);
  if (!row) throw new ServiceError("NOT_FOUND", "Invoice not found.");

  const items = await db
    .select()
    .from(invoiceItems)
    .where(and(eq(invoiceItems.invoiceId, id), eq(invoiceItems.orgId, ctx.orgId)))
    .orderBy(asc(invoiceItems.position));
  return { ...row.invoice, customer: row.customer, org: row.org, items };
}

async function assertCustomerInOrg(tx, ctx, customerId) {
  const [customer] = await tx
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.id, customerId), eq(customers.orgId, ctx.orgId)))
    .limit(1);
  if (!customer) throw new ServiceError("INVALID", "Choose one of your customers.");
}

async function writeItems(tx, ctx, invoiceId, lines) {
  await tx.delete(invoiceItems).where(eq(invoiceItems.invoiceId, invoiceId));
  await tx.insert(invoiceItems).values(
    lines.map((line, position) => ({
      orgId: ctx.orgId,
      invoiceId,
      position,
      description: line.description,
      quantity: line.quantity,
      unitPriceMinor: line.unitPriceMinor,
      taxRateBps: line.taxRateBps,
    })),
  );
}

/** Creates a draft. It has no number yet; one is assigned when it is sent. */
export async function createInvoice(ctx, input) {
  assertCan(ctx, "invoices:write");
  return db.transaction(async (tx) => {
    await assertCustomerInOrg(tx, ctx, input.customerId);
    const [org] = await tx
      .select({ currency: organizations.currency })
      .from(organizations)
      .where(eq(organizations.id, ctx.orgId))
      .limit(1);
    const totals = calculateTotals(input.items);
    const [invoice] = await tx
      .insert(invoices)
      .values({
        orgId: ctx.orgId,
        customerId: input.customerId,
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        notes: input.notes,
        currency: org.currency,
        subtotalMinor: totals.subtotalMinor,
        taxMinor: totals.taxMinor,
        totalMinor: totals.totalMinor,
        createdBy: ctx.userId,
      })
      .returning();
    await writeItems(tx, ctx, invoice.id, input.items);
    await logActivity(tx, ctx, "invoice.created", "invoice", invoice.id, { totalMinor: totals.totalMinor });
    return invoice;
  });
}

/** Locks the invoice row for the rest of the transaction so two requests can't change it at once. */
async function lockInvoice(tx, ctx, id) {
  const result = await tx.execute(
    sql`select id, status, number, total_minor, currency from ${invoices} where id = ${id} and org_id = ${ctx.orgId} for update`,
  );
  const row = result.rows[0];
  if (!row) throw new ServiceError("NOT_FOUND", "Invoice not found.");
  return { id: row.id, status: row.status, number: row.number, totalMinor: Number(row.total_minor), currency: row.currency };
}

export async function updateDraftInvoice(ctx, id, input) {
  assertUuid(id, "Invoice not found.");
  assertCan(ctx, "invoices:write");
  return db.transaction(async (tx) => {
    const current = await lockInvoice(tx, ctx, id);
    if (!isInvoiceEditable(current.status)) {
      throw new ServiceError("CONFLICT", "Only draft invoices can be edited.");
    }
    await assertCustomerInOrg(tx, ctx, input.customerId);
    const totals = calculateTotals(input.items);
    const [invoice] = await tx
      .update(invoices)
      .set({
        customerId: input.customerId,
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        notes: input.notes,
        subtotalMinor: totals.subtotalMinor,
        taxMinor: totals.taxMinor,
        totalMinor: totals.totalMinor,
      })
      .where(eq(invoices.id, id))
      .returning();
    await writeItems(tx, ctx, id, input.items);
    await logActivity(tx, ctx, "invoice.updated", "invoice", id, { totalMinor: totals.totalMinor });
    return invoice;
  });
}

export async function deleteDraftInvoice(ctx, id) {
  assertUuid(id, "Invoice not found.");
  assertCan(ctx, "invoices:write");
  return db.transaction(async (tx) => {
    const current = await lockInvoice(tx, ctx, id);
    if (!isInvoiceEditable(current.status)) {
      throw new ServiceError("CONFLICT", "Only draft invoices can be deleted.");
    }
    await tx.delete(invoices).where(eq(invoices.id, id));
    await logActivity(tx, ctx, "invoice.deleted", "invoice", null, { totalMinor: current.totalMinor });
  });
}

/** draft -> sent. Takes the company's next invoice number, so numbers are unique and have no gaps. */
export async function sendInvoice(ctx, id, now = new Date()) {
  assertUuid(id, "Invoice not found.");
  assertCan(ctx, "invoices:write");
  return db.transaction(async (tx) => {
    const current = await lockInvoice(tx, ctx, id);
    if (!canTransitionInvoice(current.status, "sent")) {
      throw new ServiceError("CONFLICT", "Only draft invoices can be sent.");
    }
    // The UPDATE takes a row lock on the company, so concurrent sends are handed numbers one at a time.
    const result = await tx.execute(
      sql`update ${organizations} set next_invoice_number = next_invoice_number + 1
          where id = ${ctx.orgId}
          returning invoice_prefix, next_invoice_number - 1 as sequence`,
    );
    const { invoice_prefix: prefix, sequence } = result.rows[0];
    const number = formatInvoiceNumber(prefix, sequence);
    const [invoice] = await tx
      .update(invoices)
      .set({ status: "sent", number, sentAt: now })
      .where(eq(invoices.id, id))
      .returning();
    await logActivity(tx, ctx, "invoice.sent", "invoice", id, { number, totalMinor: current.totalMinor });
    return invoice;
  });
}

export async function markInvoicePaid(ctx, id, now = new Date()) {
  assertUuid(id, "Invoice not found.");
  assertCan(ctx, "invoices:write");
  return db.transaction(async (tx) => {
    const current = await lockInvoice(tx, ctx, id);
    if (!canTransitionInvoice(current.status, "paid")) {
      throw new ServiceError("CONFLICT", "Only sent invoices can be marked as paid.");
    }
    const [invoice] = await tx.update(invoices).set({ status: "paid", paidAt: now }).where(eq(invoices.id, id)).returning();
    await logActivity(tx, ctx, "invoice.paid", "invoice", id, { number: current.number, totalMinor: current.totalMinor });
    return invoice;
  });
}

export async function voidInvoice(ctx, id, now = new Date()) {
  assertUuid(id, "Invoice not found.");
  assertCan(ctx, "invoices:void");
  return db.transaction(async (tx) => {
    const current = await lockInvoice(tx, ctx, id);
    if (!canTransitionInvoice(current.status, "void")) {
      throw new ServiceError("CONFLICT", "Only sent invoices can be voided.");
    }
    const [invoice] = await tx.update(invoices).set({ status: "void", voidedAt: now }).where(eq(invoices.id, id)).returning();
    await logActivity(tx, ctx, "invoice.voided", "invoice", id, { number: current.number });
    return invoice;
  });
}
