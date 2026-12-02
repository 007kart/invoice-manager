import { beforeEach, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { customerInput, db, invoiceInput, lineInput, makeCompany, makeCustomer, makeDraft, resetDb } from "../support/db";
import { createInvoice, deleteDraftInvoice, getInvoice, listInvoices, markInvoicePaid, sendInvoice, updateDraftInvoice, voidInvoice, invoiceStatusCounts } from "@/server/services/invoices";
import { updateSettings } from "@/server/services/organization";
import { createCustomer, deleteCustomer } from "@/server/services/customers";

describe("invoices", () => {
  let co;

  beforeEach(async () => {
    await resetDb();
    co = await makeCompany();
  });

  it("creates a draft with computed totals, no number and the company's currency", async () => {
    const customer = await makeCustomer(co.adminCtx);
    const invoice = await createInvoice(
      co.accountantCtx,
      invoiceInput(customer.id, { items: [lineInput({ quantity: 2, unitPriceMinor: 150_000, taxRateBps: 1800 }), lineInput({ description: "Extra", quantity: 1, unitPriceMinor: 99_999, taxRateBps: 500 })] }),
    );
    expect(invoice).toMatchObject({ status: "draft", number: null, currency: "INR", subtotalMinor: 399_999, taxMinor: 59_000, totalMinor: 458_999, createdBy: co.accountant.id });

    const full = await getInvoice(co.adminCtx, invoice.id);
    expect(full.items.map((i) => [i.position, i.description])).toEqual([[0, "Consulting"], [1, "Extra"]]);
    expect(full.customer.id).toBe(customer.id);
    expect(full.org.name).toBeTruthy();
  });

  it("assigns numbers when sending, using the company prefix, with no gaps", async () => {
    await updateSettings(co.adminCtx, { name: "Acme", address: null, taxId: null, currency: "INR", invoicePrefix: "ACM" });
    const drafts = [];
    for (let i = 0; i < 3; i++) drafts.push((await makeDraft(co.adminCtx)).invoice);
    // Sent out of creation order: numbers follow the order of sending.
    const numbers = [];
    for (const d of [drafts[2], drafts[0], drafts[1]]) numbers.push((await sendInvoice(co.adminCtx, d.id)).number);
    expect(numbers).toEqual(["ACM-0001", "ACM-0002", "ACM-0003"]);
  });

  it("hands out unique, gap-free numbers when many invoices are sent at the same time", async () => {
    const drafts = await Promise.all(Array.from({ length: 12 }, () => makeDraft(co.adminCtx)));
    const sent = await Promise.all(drafts.map((d) => sendInvoice(co.adminCtx, d.invoice.id)));
    const sequences = sent.map((s) => Number(s.number.split("-")[1])).sort((a, b) => a - b);
    expect(sequences).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
  });

  it("numbers each company separately", async () => {
    const other = await makeCompany();
    const first = await sendInvoice(co.adminCtx, (await makeDraft(co.adminCtx)).invoice.id);
    const second = await sendInvoice(other.adminCtx, (await makeDraft(other.adminCtx)).invoice.id);
    expect(first.number).toBe("INV-0001");
    expect(second.number).toBe("INV-0001");
  });

  it("only sends a draft once, even when two requests race", async () => {
    const { invoice } = await makeDraft(co.adminCtx);
    const results = await Promise.allSettled([sendInvoice(co.adminCtx, invoice.id), sendInvoice(co.adminCtx, invoice.id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((r) => r.status === "rejected")[0].reason).toMatchObject({ code: "CONFLICT" });
    // The loser must not have used up a number.
    const next = await sendInvoice(co.adminCtx, (await makeDraft(co.adminCtx)).invoice.id);
    expect(next.number).toBe("INV-0002");
  });

  it("follows draft -> sent -> paid and records the timestamps", async () => {
    const { invoice } = await makeDraft(co.accountantCtx);
    const now = new Date("2026-03-05T10:00:00Z");
    const sent = await sendInvoice(co.accountantCtx, invoice.id, now);
    expect(sent).toMatchObject({ status: "sent", sentAt: now });
    const paid = await markInvoicePaid(co.accountantCtx, invoice.id, new Date("2026-03-09T10:00:00Z"));
    expect(paid).toMatchObject({ status: "paid", paidAt: new Date("2026-03-09T10:00:00Z") });
  });

  it("rejects transitions that aren't allowed", async () => {
    const { invoice } = await makeDraft(co.adminCtx);
    await expect(markInvoicePaid(co.adminCtx, invoice.id)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(voidInvoice(co.adminCtx, invoice.id)).rejects.toMatchObject({ code: "CONFLICT" });
    await sendInvoice(co.adminCtx, invoice.id);
    await expect(sendInvoice(co.adminCtx, invoice.id)).rejects.toMatchObject({ code: "CONFLICT" });
    await markInvoicePaid(co.adminCtx, invoice.id);
    await expect(voidInvoice(co.adminCtx, invoice.id)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(markInvoicePaid(co.adminCtx, invoice.id)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("freezes an invoice once it is sent", async () => {
    const { customer, invoice } = await makeDraft(co.adminCtx);
    await sendInvoice(co.adminCtx, invoice.id);
    await expect(updateDraftInvoice(co.adminCtx, invoice.id, invoiceInput(customer.id))).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(deleteDraftInvoice(co.adminCtx, invoice.id)).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("replaces line items and recalculates when a draft is edited", async () => {
    const { customer, invoice } = await makeDraft(co.adminCtx);
    const updated = await updateDraftInvoice(co.adminCtx, invoice.id, invoiceInput(customer.id, { items: [lineInput({ description: "Only line", quantity: 3, unitPriceMinor: 10_000, taxRateBps: 0 })], notes: "Net 15" }));
    expect(updated).toMatchObject({ subtotalMinor: 30_000, taxMinor: 0, totalMinor: 30_000, notes: "Net 15" });
    const full = await getInvoice(co.adminCtx, invoice.id);
    expect(full.items).toHaveLength(1);
    expect(full.items[0].description).toBe("Only line");
  });

  it("deletes a draft and its lines", async () => {
    const { invoice } = await makeDraft(co.adminCtx);
    await deleteDraftInvoice(co.adminCtx, invoice.id);
    await expect(getInvoice(co.adminCtx, invoice.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const left = await db.execute(sql`select count(*)::int as n from invoice_items where invoice_id = ${invoice.id}`);
    expect(left.rows[0].n).toBe(0);
  });

  it("lets only admins void, and only sent invoices", async () => {
    const { invoice } = await makeDraft(co.accountantCtx);
    await sendInvoice(co.accountantCtx, invoice.id);
    await expect(voidInvoice(co.accountantCtx, invoice.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const voided = await voidInvoice(co.adminCtx, invoice.id, new Date("2026-03-06T00:00:00Z"));
    expect(voided.status).toBe("void");
    expect(voided.number).toBeTruthy(); // the number stays used, so the sequence has no hole
  });

  it("filters, searches and counts", async () => {
    const acme = await makeCustomer(co.adminCtx, { name: "Acme Traders" });
    const zen = await makeCustomer(co.adminCtx, { name: "Zen 100% Studio" });
    const a1 = await createInvoice(co.adminCtx, invoiceInput(acme.id));
    await createInvoice(co.adminCtx, invoiceInput(zen.id));
    await sendInvoice(co.adminCtx, a1.id);

    expect((await listInvoices(co.adminCtx, { status: "sent" })).rows.map((r) => r.customerName)).toEqual(["Acme Traders"]);
    expect((await listInvoices(co.adminCtx, { search: "acme" })).total).toBe(1);
    expect((await listInvoices(co.adminCtx, { search: "INV-0001" })).total).toBe(1);
    expect((await listInvoices(co.adminCtx, { search: "100%" })).total).toBe(1);
    expect((await listInvoices(co.adminCtx, { search: "%" })).total).toBe(1); // a literal %, not a wildcard
    expect(await invoiceStatusCounts(co.adminCtx)).toEqual({ draft: 1, sent: 1, paid: 0, void: 0 });
  });

  it("paginates newest first", async () => {
    const customer = await makeCustomer(co.adminCtx);
    for (let i = 1; i <= 23; i++) {
      await createInvoice(co.adminCtx, invoiceInput(customer.id, { issueDate: `2026-03-${String(i).padStart(2, "0")}`, dueDate: "2026-04-30" }));
    }
    const page1 = await listInvoices(co.adminCtx, { page: 1 });
    const page2 = await listInvoices(co.adminCtx, { page: 2 });
    expect(page1).toMatchObject({ total: 23, pageCount: 2, page: 1 });
    expect(page1.rows).toHaveLength(20);
    expect(page1.rows[0].issueDate).toBe("2026-03-23");
    expect(page2.rows).toHaveLength(3);
    expect(page2.rows.at(-1).issueDate).toBe("2026-03-01");
    expect((await listInvoices(co.adminCtx, { page: "garbage" })).page).toBe(1);
  });

  it("keeps a customer with invoices from being deleted", async () => {
    const { customer } = await makeDraft(co.adminCtx);
    await expect(deleteCustomer(co.adminCtx, customer.id)).rejects.toMatchObject({ code: "CONFLICT" });
    const lonely = await createCustomer(co.adminCtx, customerInput());
    await expect(deleteCustomer(co.adminCtx, lonely.id)).resolves.toBeUndefined();
  });

  it("locks the currency once an invoice exists", async () => {
    const settings = { name: "Acme", address: null, taxId: null, currency: "USD", invoicePrefix: "INV" };
    await expect(updateSettings(co.adminCtx, settings)).resolves.toMatchObject({ currency: "USD" });
    await makeDraft(co.adminCtx);
    await expect(updateSettings(co.adminCtx, { ...settings, currency: "EUR" })).rejects.toMatchObject({ code: "CONFLICT" });
    // Other settings can still change.
    await expect(updateSettings(co.adminCtx, { ...settings, name: "Acme 2" })).resolves.toMatchObject({ name: "Acme 2" });
    // New invoices use the company currency at the time they are created.
    expect((await getInvoice(co.adminCtx, (await makeDraft(co.adminCtx)).invoice.id)).currency).toBe("USD");
  });

  it("is protected by database constraints as a last line of defence", async () => {
    const { invoice } = await makeDraft(co.adminCtx);
    const run = (query) => db.execute(query);
    await expect(run(sql`update invoices set total_minor = 1 where id = ${invoice.id}`)).rejects.toThrow();
    await expect(run(sql`update invoices set due_date = '2000-01-01' where id = ${invoice.id}`)).rejects.toThrow();
    await expect(run(sql`update invoices set status = 'sent' where id = ${invoice.id}`)).rejects.toThrow(); // sent without a number
    await expect(run(sql`update invoice_items set quantity = 0 where invoice_id = ${invoice.id}`)).rejects.toThrow();
    await expect(run(sql`update invoice_items set tax_rate_bps = 10001 where invoice_id = ${invoice.id}`)).rejects.toThrow();
  });
});
