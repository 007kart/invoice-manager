import Link from "next/link";
import { InvoiceStatusBadge } from "@/components/badges";
import { buttonClass, primaryButton } from "@/components/form";
import { Card, EmptyState, FilterTabs, PageHeader, Pagination, SearchForm, td, th } from "@/components/ui";
import { INVOICE_STATUSES } from "@/lib/constants";
import { formatDate, todayISO } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { isInvoiceOverdue } from "@/lib/workflow";
import { requireUser, toContext } from "@/server/auth";
import { invoiceStatusCounts, listInvoices } from "@/server/services/invoices";

export const metadata = { title: "Invoices" };

export default async function InvoicesPage({ searchParams }) {
  const user = await requireUser();
  const ctx = toContext(user);
  const params = await searchParams;
  const status = INVOICE_STATUSES.includes(params.status) ? params.status : undefined;
  const q = typeof params.q === "string" ? params.q : "";

  const [{ rows, total, page, pageCount }, counts] = await Promise.all([
    listInvoices(ctx, { status, search: q, page: params.page }),
    invoiceStatusCounts(ctx),
  ]);
  const today = todayISO();
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  const tabs = [
    { value: "", label: "All", count: all },
    ...INVOICE_STATUSES.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1), count: counts[s] })),
  ];

  return (
    <>
      <PageHeader
        title="Invoices"
        actions={
          <Link href="/invoices/new" className={primaryButton}>
            New invoice
          </Link>
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <FilterTabs basePath="/invoices" current={status} tabs={tabs} extraQuery={q ? { q } : {}} />
        <SearchForm action="/invoices" defaultValue={q} placeholder="Search number or customer" hidden={{ status }} />
      </div>
      <Card>
        {rows.length === 0 ? (
          <EmptyState title={all === 0 ? "No invoices yet" : "No invoices match"}>
            {all === 0 ? "Create your first invoice from a customer and a few line items." : "Try a different filter or search."}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-200">
                <tr>
                  <th className={th}>Number</th>
                  <th className={th}>Customer</th>
                  <th className={th}>Issued</th>
                  <th className={th}>Due</th>
                  <th className={th}>Status</th>
                  <th className={`${th} text-right`}>Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className={td}>
                      <Link href={`/invoices/${inv.id}`} className="font-medium text-teal-800 underline">
                        {inv.number ?? "Draft"}
                      </Link>
                    </td>
                    <td className={td}>{inv.customerName}</td>
                    <td className={td}>{formatDate(inv.issueDate)}</td>
                    <td className={td}>{formatDate(inv.dueDate)}</td>
                    <td className={td}>
                      <InvoiceStatusBadge status={inv.status} overdue={isInvoiceOverdue(inv, today)} />
                    </td>
                    <td className={`${td} text-right tabular-nums`}>{formatMoney(inv.totalMinor, inv.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-2 text-xs text-slate-500">{total} invoice{total === 1 ? "" : "s"}</p>
      <Pagination basePath="/invoices" page={page} pageCount={pageCount} query={{ ...(status ? { status } : {}), ...(q ? { q } : {}) }} />
    </>
  );
}
