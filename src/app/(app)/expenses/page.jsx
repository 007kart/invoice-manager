import Link from "next/link";
import { ExpenseStatusBadge } from "@/components/badges";
import { primaryButton } from "@/components/form";
import { Card, EmptyState, FilterTabs, PageHeader, Pagination, SearchForm, td, th } from "@/components/ui";
import { EXPENSE_CATEGORY_LABELS, EXPENSE_STATUSES } from "@/lib/constants";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { canReviewExpense } from "@/lib/workflow";
import { requireUser, toContext } from "@/server/auth";
import { expenseStatusCounts, listExpenses } from "@/server/services/expenses";
import { getOrganization } from "@/server/services/organization";
import { ReviewControls } from "./review-controls";

export const metadata = { title: "Expenses" };

export default async function ExpensesPage({ searchParams }) {
  const user = await requireUser();
  const ctx = toContext(user);
  const params = await searchParams;
  const status = EXPENSE_STATUSES.includes(params.status) ? params.status : undefined;
  const q = typeof params.q === "string" ? params.q : "";

  const [{ rows, total, page, pageCount }, counts, org] = await Promise.all([
    listExpenses(ctx, { status, search: q, page: params.page }),
    expenseStatusCounts(ctx),
    getOrganization(ctx.orgId),
  ]);
  const all = counts.pending + counts.approved + counts.rejected;
  const tabs = [
    { value: "", label: "All", count: all },
    ...EXPENSE_STATUSES.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1), count: counts[s] })),
  ];
  const reviewer = can(user.role, "expenses:review");

  return (
    <>
      <PageHeader
        title="Expenses"
        description={reviewer ? "Review what your team has spent." : "Submit expenses for an admin to approve."}
        actions={
          <Link href="/expenses/new" className={primaryButton}>
            {reviewer ? "Add expense" : "Submit expense"}
          </Link>
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <FilterTabs basePath="/expenses" current={status} tabs={tabs} extraQuery={q ? { q } : {}} />
        <SearchForm action="/expenses" defaultValue={q} placeholder="Search description or vendor" hidden={{ status }} />
      </div>
      <Card>
        {rows.length === 0 ? (
          <EmptyState title={all === 0 ? "No expenses yet" : "No expenses match"}>
            {all === 0 ? "Record a business expense. Anything an accountant submits waits for an admin's approval." : "Try a different filter or search."}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-200">
                <tr>
                  <th className={th}>Date</th>
                  <th className={th}>Description</th>
                  <th className={th}>Category</th>
                  <th className={th}>Submitted by</th>
                  <th className={th}>Status</th>
                  <th className={`${th} text-right`}>Amount</th>
                  <th className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((e) => {
                  const canReview = canReviewExpense({ id: user.id, role: user.role }, e).ok;
                  const mine = e.submittedBy === user.id;
                  return (
                    <tr key={e.id} className="align-top hover:bg-slate-50">
                      <td className={`${td} whitespace-nowrap`}>{formatDate(e.expenseDate)}</td>
                      <td className={td}>
                        <p className="font-medium">{e.description}</p>
                        {e.vendor ? <p className="text-xs text-slate-500">{e.vendor}</p> : null}
                        {e.reviewNote && e.status !== "pending" ? <p className="mt-1 text-xs text-slate-600">Note: {e.reviewNote}</p> : null}
                      </td>
                      <td className={td}>{EXPENSE_CATEGORY_LABELS[e.category]}</td>
                      <td className={td}>{mine ? "You" : e.submitterName}</td>
                      <td className={td}>
                        <ExpenseStatusBadge status={e.status} />
                      </td>
                      <td className={`${td} whitespace-nowrap text-right tabular-nums`}>{formatMoney(e.amountMinor, org.currency)}</td>
                      <td className={td}>
                        {canReview ? (
                          <ReviewControls id={e.id} description={e.description} />
                        ) : mine && e.status !== "approved" ? (
                          <Link href={`/expenses/${e.id}/edit`} className="text-sm text-teal-800 underline">
                            {e.status === "rejected" ? "Fix and resubmit" : "Edit"}
                          </Link>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-2 text-xs text-slate-500">{total} expense{total === 1 ? "" : "s"}</p>
      <Pagination basePath="/expenses" page={page} pageCount={pageCount} query={{ ...(status ? { status } : {}), ...(q ? { q } : {}) }} />
    </>
  );
}
