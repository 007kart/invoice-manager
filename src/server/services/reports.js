import { and, count, eq, gte, inArray, lt, lte, sql, sum } from "drizzle-orm";
import { addMonths, monthRange, todayISO } from "@/lib/dates";
import { buildMonthSeries } from "@/lib/report";
import { db } from "../db";
import { expenses, invoices } from "../db/schema";
import { assertCan } from "./common";

const BILLED = ["sent", "paid"];
const asNumber = (value) => Number(value ?? 0);

/**
 * Figures for one month plus a 12-month trend.
 *
 * - Revenue: invoices issued in the month that were sent or paid (drafts and voids don't count).
 * - Collected: invoices marked paid in the month.
 * - Expenses: approved expenses dated in the month. Pending and rejected ones are left out.
 * - Outstanding and overdue describe today, not the month.
 */
export async function monthlyReport(ctx, month, now = new Date()) {
  assertCan(ctx, "reports:view");
  const { start, end } = monthRange(month);
  const today = todayISO(now);
  const trendStart = `${addMonths(month, -11)}-01`;
  const inMonth = and(eq(invoices.orgId, ctx.orgId), inArray(invoices.status, BILLED), gte(invoices.issueDate, start), lte(invoices.issueDate, end));

  const [[revenue], [collected], [outstanding], [overdue], categories, revenueByMonth, expensesByMonth, [pending]] =
    await Promise.all([
      db
        .select({ total: sum(invoices.totalMinor), n: count() })
        .from(invoices)
        .where(inMonth),
      db
        .select({ total: sum(invoices.totalMinor), n: count() })
        .from(invoices)
        .where(
          and(
            eq(invoices.orgId, ctx.orgId),
            eq(invoices.status, "paid"),
            gte(invoices.paidAt, new Date(`${start}T00:00:00Z`)),
            lt(invoices.paidAt, new Date(`${addMonths(month, 1)}-01T00:00:00Z`)),
          ),
        ),
      db
        .select({ total: sum(invoices.totalMinor), n: count() })
        .from(invoices)
        .where(and(eq(invoices.orgId, ctx.orgId), eq(invoices.status, "sent"))),
      db
        .select({ total: sum(invoices.totalMinor), n: count() })
        .from(invoices)
        .where(and(eq(invoices.orgId, ctx.orgId), eq(invoices.status, "sent"), lt(invoices.dueDate, today))),
      db
        .select({ category: expenses.category, total: sum(expenses.amountMinor), n: count() })
        .from(expenses)
        .where(
          and(
            eq(expenses.orgId, ctx.orgId),
            eq(expenses.status, "approved"),
            gte(expenses.expenseDate, start),
            lte(expenses.expenseDate, end),
          ),
        )
        .groupBy(expenses.category),
      db
        .select({ month: sql`to_char(${invoices.issueDate}, 'YYYY-MM')`.as("month"), totalMinor: sum(invoices.totalMinor) })
        .from(invoices)
        .where(
          and(eq(invoices.orgId, ctx.orgId), inArray(invoices.status, BILLED), gte(invoices.issueDate, trendStart), lte(invoices.issueDate, end)),
        )
        .groupBy(sql`1`),
      db
        .select({ month: sql`to_char(${expenses.expenseDate}, 'YYYY-MM')`.as("month"), totalMinor: sum(expenses.amountMinor) })
        .from(expenses)
        .where(
          and(eq(expenses.orgId, ctx.orgId), eq(expenses.status, "approved"), gte(expenses.expenseDate, trendStart), lte(expenses.expenseDate, end)),
        )
        .groupBy(sql`1`),
      db
        .select({ n: count(), total: sum(expenses.amountMinor) })
        .from(expenses)
        .where(and(eq(expenses.orgId, ctx.orgId), eq(expenses.status, "pending"))),
    ]);

  const expenseTotal = categories.reduce((acc, c) => acc + asNumber(c.total), 0);
  const revenueMinor = asNumber(revenue.total);
  return {
    month,
    revenueMinor,
    invoiceCount: revenue.n,
    collectedMinor: asNumber(collected.total),
    expensesMinor: expenseTotal,
    netMinor: revenueMinor - expenseTotal,
    outstandingMinor: asNumber(outstanding.total),
    outstandingCount: outstanding.n,
    overdueMinor: asNumber(overdue.total),
    overdueCount: overdue.n,
    pendingExpenseCount: pending.n,
    pendingExpenseMinor: asNumber(pending.total),
    categories: categories
      .map((c) => ({ category: c.category, totalMinor: asNumber(c.total), count: c.n }))
      .sort((a, b) => b.totalMinor - a.totalMinor),
    series: buildMonthSeries(month, 12, revenueByMonth, expensesByMonth),
  };
}
