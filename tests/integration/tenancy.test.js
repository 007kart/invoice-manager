import { beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db, expenseInput, invoiceInput, makeCompany, makeCustomer, makeDraft, resetDb } from "../support/db";
import { getCustomer, listCustomers, updateCustomer, deleteCustomer, customerOptions } from "@/server/services/customers";
import { createInvoice, getInvoice, listInvoices, markInvoicePaid, sendInvoice, updateDraftInvoice, deleteDraftInvoice, voidInvoice, invoiceStatusCounts } from "@/server/services/invoices";
import { getExpense, listExpenses, reviewExpense, submitExpense, updateExpense, withdrawExpense } from "@/server/services/expenses";
import { monthlyReport } from "@/server/services/reports";
import { changeRole, listTeam, removeMember } from "@/server/services/users";
import { recentActivity } from "@/server/services/activity";
import { getOrganization } from "@/server/services/organization";

/**
 * The most important property of a multi-tenant app: company B can never read or change company A's data,
 * even when it knows the ids. Every service call is tried with the wrong company's context.
 */
describe("tenant isolation", () => {
  let a;
  let b;
  let aCustomer;
  let aInvoice;
  let aSentInvoice;
  let aExpense;

  beforeAll(async () => {
    await resetDb();
    a = await makeCompany("Alpha Ltd");
    b = await makeCompany("Beta Ltd");
    aCustomer = await makeCustomer(a.adminCtx, { name: "Alpha client" });
    aInvoice = (await makeDraft(a.adminCtx)).invoice;
    aSentInvoice = await sendInvoice(a.adminCtx, (await makeDraft(a.adminCtx)).invoice.id);
    aExpense = await submitExpense(a.accountantCtx, expenseInput());
    // Company B has its own data so lists aren't trivially empty.
    await makeCustomer(b.adminCtx, { name: "Beta client" });
    await makeDraft(b.adminCtx);
    await submitExpense(b.accountantCtx, expenseInput({ description: "Beta only" }));
  });

  const notFound = (promise) => expect(promise).rejects.toMatchObject({ code: "NOT_FOUND" });

  it("lists only the caller's own rows", async () => {
    const customers = await listCustomers(b.adminCtx);
    expect(customers.rows.map((c) => c.name)).toEqual(["Beta client", expect.any(String)]);
    expect((await customerOptions(b.adminCtx)).some((c) => c.id === aCustomer.id)).toBe(false);

    const invoices = await listInvoices(b.adminCtx);
    expect(invoices.rows.every((r) => r.id !== aInvoice.id && r.id !== aSentInvoice.id)).toBe(true);
    expect(invoices.total).toBe(1);

    const expenses = await listExpenses(b.adminCtx);
    expect(expenses.rows.map((e) => e.description)).toEqual(["Beta only"]);
    expect(await invoiceStatusCounts(b.adminCtx)).toEqual({ draft: 1, sent: 0, paid: 0, void: 0 });
  });

  it("can't read another company's records by id", async () => {
    await notFound(getCustomer(b.adminCtx, aCustomer.id));
    await notFound(getInvoice(b.adminCtx, aInvoice.id));
    await notFound(getExpense(b.adminCtx, aExpense.id));
  });

  it("can't change another company's customers", async () => {
    await notFound(updateCustomer(b.adminCtx, aCustomer.id, { name: "Hacked", email: null, address: null, taxId: null }));
    await notFound(deleteCustomer(b.adminCtx, aCustomer.id));
    expect((await getCustomer(a.adminCtx, aCustomer.id)).name).toBe("Alpha client");
  });

  it("can't change another company's invoices", async () => {
    const input = invoiceInput(aCustomer.id);
    await notFound(updateDraftInvoice(b.adminCtx, aInvoice.id, input));
    await notFound(deleteDraftInvoice(b.adminCtx, aInvoice.id));
    await notFound(sendInvoice(b.adminCtx, aInvoice.id));
    await notFound(markInvoicePaid(b.adminCtx, aSentInvoice.id));
    await notFound(voidInvoice(b.adminCtx, aSentInvoice.id));
    expect((await getInvoice(a.adminCtx, aSentInvoice.id)).status).toBe("sent");
  });

  it("can't create an invoice for another company's customer", async () => {
    await expect(createInvoice(b.adminCtx, invoiceInput(aCustomer.id))).rejects.toMatchObject({ code: "INVALID" });
  });

  it("can't touch another company's expenses", async () => {
    await notFound(reviewExpense(b.adminCtx, aExpense.id, { decision: "approved", note: "" }));
    await notFound(updateExpense(b.accountantCtx, aExpense.id, expenseInput()));
    await notFound(withdrawExpense(b.accountantCtx, aExpense.id));
    expect((await getExpense(a.adminCtx, aExpense.id)).status).toBe("pending");
  });

  it("can't manage another company's team", async () => {
    expect((await listTeam(b.adminCtx)).every((u) => u.orgId === b.orgId)).toBe(true);
    await notFound(changeRole(b.adminCtx, a.accountant.id, "admin"));
    await notFound(removeMember(b.adminCtx, a.accountant.id));
  });

  it("reports and activity only include the caller's data", async () => {
    const report = await monthlyReport(b.adminCtx, "2026-03");
    expect(report.revenueMinor).toBe(0);
    expect(report.pendingExpenseCount).toBe(1);
    const activity = await recentActivity(b.adminCtx, 100);
    const rows = await db.execute(sql`select count(*)::int as n from activity_log where org_id = ${b.orgId}`);
    expect(activity.length).toBe(rows.rows[0].n);
  });

  it("treats a malformed id as not found rather than a server error", async () => {
    await notFound(getInvoice(a.adminCtx, "not-a-uuid"));
    await notFound(getCustomer(a.adminCtx, "123"));
    await notFound(getExpense(a.adminCtx, ""));
    await notFound(sendInvoice(a.adminCtx, "'; drop table invoices; --"));
  });

  it("reads the right company by id", async () => {
    expect((await getOrganization(a.orgId)).name).toBe("Alpha Ltd");
    expect((await getOrganization(b.orgId)).name).toBe("Beta Ltd");
  });
});
