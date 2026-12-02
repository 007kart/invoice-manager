import { beforeEach, describe, expect, it } from "vitest";
import { changeRole, createTeamMember } from "@/server/services/users";
import { expenseInput, makeCompany, resetDb } from "../support/db";
import { expenseStatusCounts, getExpense, listExpenses, reviewExpense, submitExpense, updateExpense, withdrawExpense } from "@/server/services/expenses";
import { recentActivity } from "@/server/services/activity";

describe("expense approval workflow", () => {
  let co;

  beforeEach(async () => {
    await resetDb();
    co = await makeCompany();
  });

  it("holds an accountant's expense as pending until an admin approves it", async () => {
    const expense = await submitExpense(co.accountantCtx, expenseInput());
    expect(expense).toMatchObject({ status: "pending", submittedBy: co.accountant.id, reviewedBy: null, amountMinor: 32_000 });

    const now = new Date("2026-03-04T09:00:00Z");
    const approved = await reviewExpense(co.adminCtx, expense.id, { decision: "approved", note: "" }, now);
    expect(approved).toMatchObject({ status: "approved", reviewedBy: co.admin.id, reviewedAt: now, reviewNote: null });
  });

  it("records the reason when an expense is rejected", async () => {
    const expense = await submitExpense(co.accountantCtx, expenseInput());
    const rejected = await reviewExpense(co.adminCtx, expense.id, { decision: "rejected", note: "No receipt attached" });
    expect(rejected).toMatchObject({ status: "rejected", reviewNote: "No receipt attached" });
    expect((await getExpense(co.accountantCtx, expense.id)).reviewNote).toBe("No receipt attached");
  });

  it("only lets admins review", async () => {
    const expense = await submitExpense(co.accountantCtx, expenseInput());
    await expect(reviewExpense(co.accountantCtx, expense.id, { decision: "approved", note: "" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const second = await createTeamMember(co.adminCtx, { name: "Second Accountant", email: "second@example.com", password: "password-123", role: "accountant" });
    await expect(reviewExpense({ userId: second.id, orgId: second.orgId, role: "accountant" }, expense.id, { decision: "approved", note: "" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect((await getExpense(co.adminCtx, expense.id)).status).toBe("pending");
  });

  it("stops an admin approving their own expense, so a second admin has to", async () => {
    const second = await createTeamMember(co.adminCtx, { name: "Second Admin", email: "admin2@example.com", password: "password-123", role: "admin" });
    const secondCtx = { userId: second.id, orgId: second.orgId, role: "admin" };
    // An accountant submits an expense and is then promoted to admin: even so, they can't approve it themselves.
    const expense = await submitExpense(co.accountantCtx, expenseInput());
    await changeRole(co.adminCtx, co.accountant.id, "admin");
    const promotedCtx = { ...co.accountantCtx, role: "admin" };
    await expect(reviewExpense(promotedCtx, expense.id, { decision: "approved", note: "" })).rejects.toMatchObject({ code: "FORBIDDEN", message: "You can't review an expense you submitted." });
    await expect(reviewExpense(secondCtx, expense.id, { decision: "approved", note: "" })).resolves.toMatchObject({ status: "approved" });
  });

  it("approves an admin's own expense on entry and says so", async () => {
    const expense = await submitExpense(co.adminCtx, expenseInput());
    expect(expense).toMatchObject({ status: "approved", reviewedBy: co.admin.id, reviewNote: "Auto-approved (entered by an admin)" });
    const [latest] = await recentActivity(co.adminCtx, 1);
    expect(latest.detail).toMatchObject({ autoApproved: true });
  });

  it("can only be reviewed once", async () => {
    const expense = await submitExpense(co.accountantCtx, expenseInput());
    await reviewExpense(co.adminCtx, expense.id, { decision: "approved", note: "" });
    await expect(reviewExpense(co.adminCtx, expense.id, { decision: "rejected", note: "changed my mind" })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("applies exactly one decision when two admins review at the same moment", async () => {
    const second = await createTeamMember(co.adminCtx, { name: "Second Admin", email: "admin3@example.com", password: "password-123", role: "admin" });
    const secondCtx = { userId: second.id, orgId: second.orgId, role: "admin" };
    const expense = await submitExpense(co.accountantCtx, expenseInput());
    const results = await Promise.allSettled([
      reviewExpense(co.adminCtx, expense.id, { decision: "approved", note: "" }),
      reviewExpense(secondCtx, expense.id, { decision: "rejected", note: "no" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("lets the submitter fix a rejected expense, which goes back to pending", async () => {
    const expense = await submitExpense(co.accountantCtx, expenseInput());
    await reviewExpense(co.adminCtx, expense.id, { decision: "rejected", note: "Amount looks wrong" });
    const fixed = await updateExpense(co.accountantCtx, expense.id, expenseInput({ amount: 29_900, description: "Train ticket (corrected)" }));
    expect(fixed).toMatchObject({ status: "pending", amountMinor: 29_900, reviewedBy: null, reviewNote: null, reviewedAt: null });
    const log = await recentActivity(co.adminCtx, 3);
    expect(log.map((l) => l.action)).toContain("expense.resubmitted");
  });

  it("locks an approved expense", async () => {
    const expense = await submitExpense(co.accountantCtx, expenseInput());
    await reviewExpense(co.adminCtx, expense.id, { decision: "approved", note: "" });
    await expect(updateExpense(co.accountantCtx, expense.id, expenseInput())).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(withdrawExpense(co.accountantCtx, expense.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("only lets the submitter change or withdraw their own expense", async () => {
    const expense = await submitExpense(co.accountantCtx, expenseInput());
    await expect(updateExpense(co.adminCtx, expense.id, expenseInput())).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(withdrawExpense(co.adminCtx, expense.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await withdrawExpense(co.accountantCtx, expense.id);
    await expect(getExpense(co.adminCtx, expense.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("lists, filters, searches and counts", async () => {
    await submitExpense(co.accountantCtx, expenseInput({ description: "Figma licence", vendor: "Figma", category: "software" }));
    const taxi = await submitExpense(co.accountantCtx, expenseInput({ description: "Taxi to client", expenseDate: "2026-03-10" }));
    await submitExpense(co.adminCtx, expenseInput({ description: "Office chairs", category: "office" }));
    await reviewExpense(co.adminCtx, taxi.id, { decision: "rejected", note: "Personal trip" });

    expect(await expenseStatusCounts(co.adminCtx)).toEqual({ pending: 1, approved: 1, rejected: 1 });
    expect((await listExpenses(co.adminCtx, { status: "pending" })).rows.map((r) => r.description)).toEqual(["Figma licence"]);
    expect((await listExpenses(co.adminCtx, { search: "figma" })).total).toBe(1);
    expect((await listExpenses(co.adminCtx)).rows[0].description).toBe("Taxi to client"); // newest expense date first
    expect((await listExpenses(co.adminCtx)).rows[0].submitterName).toBeTruthy();
  });

  it("is protected by a database constraint against zero amounts", async () => {
    await expect(submitExpense(co.accountantCtx, expenseInput({ amount: 0 }))).rejects.toThrow();
  });
});
