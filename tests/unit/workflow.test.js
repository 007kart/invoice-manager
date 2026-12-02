import { describe, expect, it } from "vitest";
import { can } from "@/lib/permissions";
import { canEditExpense, canReviewExpense, canTransitionInvoice, initialExpenseStatus, isInvoiceEditable, isInvoiceOverdue } from "@/lib/workflow";

describe("invoice workflow", () => {
  it("allows only draft -> sent, sent -> paid and sent -> void", () => {
    const allowed = [["draft", "sent"], ["sent", "paid"], ["sent", "void"]];
    const statuses = ["draft", "sent", "paid", "void"];
    for (const from of statuses) {
      for (const to of statuses) {
        const expected = allowed.some(([a, b]) => a === from && b === to);
        expect(canTransitionInvoice(from, to), `${from} -> ${to}`).toBe(expected);
      }
    }
  });

  it("only lets drafts be edited", () => {
    expect(isInvoiceEditable("draft")).toBe(true);
    for (const s of ["sent", "paid", "void"]) expect(isInvoiceEditable(s)).toBe(false);
  });

  it("calls a sent invoice overdue only after its due date", () => {
    const invoice = (status, dueDate) => ({ status, dueDate });
    expect(isInvoiceOverdue(invoice("sent", "2026-03-03"), "2026-03-04")).toBe(true);
    expect(isInvoiceOverdue(invoice("sent", "2026-03-04"), "2026-03-04")).toBe(false);
    expect(isInvoiceOverdue(invoice("paid", "2026-01-01"), "2026-03-04")).toBe(false);
    expect(isInvoiceOverdue(invoice("draft", "2026-01-01"), "2026-03-04")).toBe(false);
    expect(isInvoiceOverdue(invoice("void", "2026-01-01"), "2026-03-04")).toBe(false);
  });
});

describe("expense workflow", () => {
  const pending = { status: "pending", submittedBy: "u-acc" };

  it("lets an admin review someone else's pending expense", () => {
    expect(canReviewExpense({ id: "u-admin", role: "admin" }, pending)).toEqual({ ok: true });
  });

  it("stops accountants reviewing", () => {
    const result = canReviewExpense({ id: "u-other", role: "accountant" }, pending);
    expect(result.ok).toBe(false);
  });

  it("stops anyone approving their own expense", () => {
    const result = canReviewExpense({ id: "u-acc", role: "admin" }, pending);
    expect(result).toEqual({ ok: false, reason: "You can't review an expense you submitted." });
  });

  it("stops a second review", () => {
    for (const status of ["approved", "rejected"]) {
      expect(canReviewExpense({ id: "u-admin", role: "admin" }, { ...pending, status }).ok).toBe(false);
    }
  });

  it("lets the submitter edit until approval, and nobody else", () => {
    const me = { id: "u-acc" };
    expect(canEditExpense(me, pending).ok).toBe(true);
    expect(canEditExpense(me, { ...pending, status: "rejected" }).ok).toBe(true);
    expect(canEditExpense(me, { ...pending, status: "approved" }).ok).toBe(false);
    expect(canEditExpense({ id: "someone-else" }, pending).ok).toBe(false);
  });

  it("approves an admin's own expense on entry, and holds an accountant's for review", () => {
    expect(initialExpenseStatus({ role: "admin" })).toBe("approved");
    expect(initialExpenseStatus({ role: "accountant" })).toBe("pending");
  });
});

describe("permissions", () => {
  it("gives admins everything", () => {
    for (const p of ["customers:write", "invoices:write", "invoices:void", "expenses:submit", "expenses:review", "reports:view", "team:manage", "settings:manage"]) {
      expect(can("admin", p), p).toBe(true);
    }
  });

  it("keeps accountants to bookkeeping", () => {
    for (const p of ["customers:write", "invoices:write", "expenses:submit", "reports:view"]) expect(can("accountant", p), p).toBe(true);
    for (const p of ["invoices:void", "expenses:review", "team:manage", "settings:manage"]) expect(can("accountant", p), p).toBe(false);
  });

  it("denies unknown roles and permissions", () => {
    expect(can("guest", "reports:view")).toBe(false);
    expect(can("admin", "nope")).toBe(false);
    expect(can(undefined, "reports:view")).toBe(false);
  });
});
