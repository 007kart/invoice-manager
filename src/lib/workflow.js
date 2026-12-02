/**
 * Status rules for invoices and expenses, kept free of database code so they are easy to test.
 */

// ---- Invoices: draft -> sent -> paid, and sent -> void. Paid and void are final.

const INVOICE_TRANSITIONS = {
  draft: ["sent"],
  sent: ["paid", "void"],
  paid: [],
  void: [],
};

export function canTransitionInvoice(from, to) {
  return INVOICE_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Only drafts can be edited or deleted. Once sent, an invoice is a record and must not change. */
export function isInvoiceEditable(status) {
  return status === "draft";
}

/** A sent invoice is overdue once its due date has passed. Derived, never stored. */
export function isInvoiceOverdue(invoice, today) {
  return invoice.status === "sent" && invoice.dueDate < today;
}

// ---- Expenses: pending -> approved | rejected. A rejected expense can be fixed and resubmitted.

export function canReviewExpense(reviewer, expense) {
  if (reviewer.role !== "admin") return { ok: false, reason: "Only admins can review expenses." };
  if (expense.status !== "pending") return { ok: false, reason: "This expense has already been reviewed." };
  if (expense.submittedBy === reviewer.id) {
    return { ok: false, reason: "You can't review an expense you submitted." };
  }
  return { ok: true };
}

/** The submitter can edit or withdraw an expense until it is approved. Approved expenses are locked. */
export function canEditExpense(user, expense) {
  if (expense.status === "approved") return { ok: false, reason: "Approved expenses can't be changed." };
  if (expense.submittedBy !== user.id) return { ok: false, reason: "Only the person who submitted it can change it." };
  return { ok: true };
}

/** Admins' own expenses are approved on entry (nobody else would have to sign them off in a one-admin company). */
export function initialExpenseStatus(submitter) {
  return submitter.role === "admin" ? "approved" : "pending";
}
