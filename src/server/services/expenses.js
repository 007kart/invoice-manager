import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { PAGE_SIZE } from "@/lib/constants";
import { canEditExpense, canReviewExpense, initialExpenseStatus } from "@/lib/workflow";
import { db } from "../db";
import { expenses, users } from "../db/schema";
import { ServiceError } from "../errors";
import { logActivity } from "./activity";
import { assertCan, assertUuid, likePattern, pageOf, pageResult } from "./common";

const columns = {
  id: expenses.id,
  description: expenses.description,
  vendor: expenses.vendor,
  category: expenses.category,
  amountMinor: expenses.amountMinor,
  expenseDate: expenses.expenseDate,
  status: expenses.status,
  reviewNote: expenses.reviewNote,
  reviewedAt: expenses.reviewedAt,
  submittedBy: expenses.submittedBy,
  submitterName: users.name,
};

export async function listExpenses(ctx, { status, search = "", page = 1 } = {}) {
  const term = search.trim();
  const where = and(
    eq(expenses.orgId, ctx.orgId),
    status ? eq(expenses.status, status) : undefined,
    term ? or(ilike(expenses.description, likePattern(term)), ilike(expenses.vendor, likePattern(term))) : undefined,
  );
  const current = pageOf(page);
  const [{ n }] = await db.select({ n: count() }).from(expenses).where(where);
  const rows = await db
    .select(columns)
    .from(expenses)
    .innerJoin(users, eq(users.id, expenses.submittedBy))
    .where(where)
    .orderBy(desc(expenses.expenseDate), desc(expenses.createdAt), desc(expenses.id))
    .limit(PAGE_SIZE)
    .offset((current - 1) * PAGE_SIZE);
  return pageResult(rows, n, current, PAGE_SIZE);
}

export async function expenseStatusCounts(ctx) {
  const rows = await db
    .select({ status: expenses.status, n: count() })
    .from(expenses)
    .where(eq(expenses.orgId, ctx.orgId))
    .groupBy(expenses.status);
  const counts = { pending: 0, approved: 0, rejected: 0 };
  for (const r of rows) counts[r.status] = r.n;
  return counts;
}

export async function getExpense(ctx, id) {
  assertUuid(id, "Expense not found.");
  const [expense] = await db
    .select(columns)
    .from(expenses)
    .innerJoin(users, eq(users.id, expenses.submittedBy))
    .where(and(eq(expenses.id, id), eq(expenses.orgId, ctx.orgId)))
    .limit(1);
  if (!expense) throw new ServiceError("NOT_FOUND", "Expense not found.");
  return expense;
}

export async function submitExpense(ctx, input, now = new Date()) {
  assertCan(ctx, "expenses:submit");
  const status = initialExpenseStatus({ role: ctx.role });
  return db.transaction(async (tx) => {
    const [expense] = await tx
      .insert(expenses)
      .values({
        orgId: ctx.orgId,
        submittedBy: ctx.userId,
        description: input.description,
        vendor: input.vendor,
        category: input.category,
        amountMinor: input.amount,
        expenseDate: input.expenseDate,
        status,
        // An admin's own expense is approved on entry; record that nobody else reviewed it.
        reviewedBy: status === "approved" ? ctx.userId : null,
        reviewedAt: status === "approved" ? now : null,
        reviewNote: status === "approved" ? "Auto-approved (entered by an admin)" : null,
      })
      .returning();
    await logActivity(tx, ctx, "expense.submitted", "expense", expense.id, {
      amountMinor: expense.amountMinor,
      description: expense.description,
      autoApproved: status === "approved",
    });
    return expense;
  });
}

async function lockExpense(tx, ctx, id) {
  const [expense] = await tx
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, id), eq(expenses.orgId, ctx.orgId)))
    .for("update")
    .limit(1);
  if (!expense) throw new ServiceError("NOT_FOUND", "Expense not found.");
  return expense;
}

/** Edit an expense you submitted. A rejected expense goes back to pending so it is reviewed again. */
export async function updateExpense(ctx, id, input) {
  assertUuid(id, "Expense not found.");
  assertCan(ctx, "expenses:submit");
  return db.transaction(async (tx) => {
    const current = await lockExpense(tx, ctx, id);
    const check = canEditExpense({ id: ctx.userId }, current);
    if (!check.ok) throw new ServiceError("FORBIDDEN", check.reason);
    const [expense] = await tx
      .update(expenses)
      .set({
        description: input.description,
        vendor: input.vendor,
        category: input.category,
        amountMinor: input.amount,
        expenseDate: input.expenseDate,
        status: "pending",
        reviewedBy: null,
        reviewedAt: null,
        reviewNote: null,
      })
      .where(eq(expenses.id, id))
      .returning();
    await logActivity(tx, ctx, current.status === "rejected" ? "expense.resubmitted" : "expense.updated", "expense", id, {
      amountMinor: expense.amountMinor,
    });
    return expense;
  });
}

export async function withdrawExpense(ctx, id) {
  assertUuid(id, "Expense not found.");
  assertCan(ctx, "expenses:submit");
  return db.transaction(async (tx) => {
    const current = await lockExpense(tx, ctx, id);
    const check = canEditExpense({ id: ctx.userId }, current);
    if (!check.ok) throw new ServiceError("FORBIDDEN", check.reason);
    await tx.delete(expenses).where(eq(expenses.id, id));
    await logActivity(tx, ctx, "expense.withdrawn", "expense", null, { description: current.description });
  });
}

/** An admin approves or rejects a pending expense that someone else submitted. */
export async function reviewExpense(ctx, id, { decision, note }, now = new Date()) {
  assertUuid(id, "Expense not found.");
  assertCan(ctx, "expenses:review");
  return db.transaction(async (tx) => {
    const current = await lockExpense(tx, ctx, id);
    const check = canReviewExpense({ id: ctx.userId, role: ctx.role }, current);
    if (!check.ok) throw new ServiceError(current.status === "pending" ? "FORBIDDEN" : "CONFLICT", check.reason);
    const [expense] = await tx
      .update(expenses)
      .set({ status: decision, reviewedBy: ctx.userId, reviewedAt: now, reviewNote: note === "" ? null : note })
      .where(eq(expenses.id, id))
      .returning();
    await logActivity(tx, ctx, `expense.${decision}`, "expense", id, {
      amountMinor: expense.amountMinor,
      description: expense.description,
    });
    return expense;
  });
}
