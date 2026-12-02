import Link from "next/link";
import { MonthChart } from "@/components/month-chart";
import { Card, PageHeader } from "@/components/ui";
import { EXPENSE_CATEGORY_LABELS } from "@/lib/constants";
import { addMonths, formatMonth, isValidMonth, monthOf, todayISO } from "@/lib/dates";
import { describeActivity, timeAgo } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { percentOf } from "@/lib/report";
import { requirePermission, toContext } from "@/server/auth";
import { recentActivity } from "@/server/services/activity";
import { getOrganization } from "@/server/services/organization";
import { monthlyReport } from "@/server/services/reports";

export const metadata = { title: "Dashboard" };

function Stat({ label, value, note, tone }) {
  return (
    <Card className="p-4" as="div">
      <p className="text-sm text-slate-600">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tone ?? ""}`}>{value}</p>
      {note ? <p className="mt-1 text-xs text-slate-500">{note}</p> : null}
    </Card>
  );
}

export default async function DashboardPage({ searchParams }) {
  const user = await requirePermission("reports:view");
  const ctx = toContext(user);
  const params = await searchParams;
  const current = monthOf(todayISO());
  const month = isValidMonth(params.month) && params.month <= current ? params.month : current;

  const [report, org, activity] = await Promise.all([monthlyReport(ctx, month), getOrganization(ctx.orgId), recentActivity(ctx, 8)]);
  const money = (minor) => formatMoney(minor, org.currency);
  const next = addMonths(month, 1);
  const categoryTotal = report.categories.reduce((a, c) => a + c.totalMinor, 0);

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`${org.name} · ${formatMonth(month, true)}`}
        actions={
          <nav aria-label="Choose month" className="flex items-center gap-1.5 text-sm">
            <Link href={`/dashboard?month=${addMonths(month, -1)}`} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-50">
              ← {formatMonth(addMonths(month, -1))}
            </Link>
            <span className="px-2 font-medium" aria-current="date">
              {formatMonth(month)}
            </span>
            {next <= current ? (
              <Link href={`/dashboard?month=${next}`} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-50">
                {formatMonth(next)} →
              </Link>
            ) : null}
          </nav>
        }
      />

      {can(user.role, "expenses:review") && report.pendingExpenseCount > 0 ? (
        <Link
          href="/expenses?status=pending"
          className="mb-4 flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100"
        >
          <span>
            <strong>{report.pendingExpenseCount}</strong> expense{report.pendingExpenseCount === 1 ? "" : "s"} waiting for your approval ({money(report.pendingExpenseMinor)})
          </span>
          <span className="font-medium underline">Review</span>
        </Link>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Revenue" value={money(report.revenueMinor)} note={`${report.invoiceCount} invoice${report.invoiceCount === 1 ? "" : "s"} issued`} />
        <Stat label="Expenses" value={money(report.expensesMinor)} note="Approved only" />
        <Stat
          label="Net"
          value={money(report.netMinor)}
          note="Revenue minus expenses"
          tone={report.netMinor < 0 ? "text-red-700" : "text-emerald-800"}
        />
        <Stat label="Collected" value={money(report.collectedMinor)} note="Invoices paid this month" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h2 className="mb-3 font-semibold">Last 12 months</h2>
          <MonthChart series={report.series} currency={org.currency} selected={month} />
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="font-semibold">Money owed to you</h2>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{money(report.outstandingMinor)}</p>
            <p className="text-sm text-slate-600">
              across {report.outstandingCount} unpaid invoice{report.outstandingCount === 1 ? "" : "s"}
            </p>
            {report.overdueCount > 0 ? (
              <Link href="/invoices?status=sent" className="mt-3 block text-sm font-medium text-red-700 underline">
                {report.overdueCount} overdue ({money(report.overdueMinor)})
              </Link>
            ) : (
              <p className="mt-3 text-sm text-emerald-800">Nothing is overdue.</p>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="font-semibold">Expenses by category</h2>
            {report.categories.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">No approved expenses in {formatMonth(month, true)}.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {report.categories.map((c) => (
                  <li key={c.category}>
                    <div className="flex justify-between text-sm">
                      <span>{EXPENSE_CATEGORY_LABELS[c.category]}</span>
                      <span className="tabular-nums">{money(c.totalMinor)}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full bg-amber-600" style={{ width: `${percentOf(c.totalMinor, categoryTotal)}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <Card className="mt-4 p-5">
        <h2 className="mb-3 font-semibold">Recent activity</h2>
        {activity.length === 0 ? (
          <p className="text-sm text-slate-600">Nothing has happened yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {activity.map((a) => (
              <li key={a.id} className="flex justify-between gap-4 py-2">
                <span>
                  <strong className="font-medium">{a.actorName ?? "Someone"}</strong> {describeActivity(a.action, a.detail)}
                </span>
                <span className="shrink-0 text-slate-500">{timeAgo(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
