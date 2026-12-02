import { lastMonths } from "./dates";

/**
 * Turns grouped rows ({ month, totalMinor }) from the database into one entry per month with zeros for
 * months that had no activity, so the chart has no gaps.
 */
export function buildMonthSeries(endMonth, count, revenueRows, expenseRows) {
  const revenue = new Map(revenueRows.map((r) => [r.month, Number(r.totalMinor)]));
  const spend = new Map(expenseRows.map((r) => [r.month, Number(r.totalMinor)]));
  return lastMonths(endMonth, count).map((month) => {
    const revenueMinor = revenue.get(month) ?? 0;
    const expensesMinor = spend.get(month) ?? 0;
    return { month, revenueMinor, expensesMinor, netMinor: revenueMinor - expensesMinor };
  });
}

/** Share of the total as a whole percent, for category bars. Returns 0 when the total is 0. */
export function percentOf(part, total) {
  return total <= 0 ? 0 : Math.round((part / total) * 100);
}
