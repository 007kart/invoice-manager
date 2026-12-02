import Link from "next/link";
import { notFound } from "next/navigation";
import { InvoiceStatusBadge } from "@/components/badges";
import { Card, PageHeader, td, th } from "@/components/ui";
import { formatDate, todayISO } from "@/lib/dates";
import { bpsToPercentText, calculateTotals, formatMoney } from "@/lib/money";
import { can } from "@/lib/permissions";
import { isInvoiceOverdue } from "@/lib/workflow";
import { requireUser, toContext } from "@/server/auth";
import { ServiceError } from "@/server/errors";
import { getInvoice } from "@/server/services/invoices";
import { InvoiceActions } from "./invoice-actions";

export async function generateMetadata({ params }) {
  const { id } = await params;
  return { title: /^[0-9a-f-]{36}$/i.test(id) ? "Invoice" : "Not found" };
}

export default async function InvoicePage({ params }) {
  const { id } = await params;
  const user = await requireUser();
  let invoice;
  try {
    invoice = await getInvoice(toContext(user), id);
  } catch (err) {
    if (err instanceof ServiceError) notFound();
    throw err;
  }
  const money = (minor) => formatMoney(minor, invoice.currency);
  const totals = calculateTotals(invoice.items);
  const overdue = isInvoiceOverdue(invoice, todayISO());

  return (
    <>
      <PageHeader
        title={invoice.number ?? "Draft invoice"}
        description={`For ${invoice.customer.name}`}
        actions={<InvoiceStatusBadge status={invoice.status} overdue={overdue} />}
      />
      <div className="mb-6">
        <InvoiceActions id={id} status={invoice.status} canWrite={can(user.role, "invoices:write")} canVoid={can(user.role, "invoices:void")} />
      </div>

      <Card className="p-6">
        <div className="grid gap-6 sm:grid-cols-3">
          <div>
            <h2 className="text-sm font-medium text-slate-500">From</h2>
            <p className="mt-1 font-medium">{invoice.org.name}</p>
            {invoice.org.address ? <p className="whitespace-pre-line text-sm text-slate-600">{invoice.org.address}</p> : null}
            {invoice.org.taxId ? <p className="text-sm text-slate-600">Tax ID: {invoice.org.taxId}</p> : null}
          </div>
          <div>
            <h2 className="text-sm font-medium text-slate-500">Bill to</h2>
            <p className="mt-1 font-medium">
              <Link href={`/customers/${invoice.customer.id}`} className="underline">
                {invoice.customer.name}
              </Link>
            </p>
            {invoice.customer.address ? <p className="whitespace-pre-line text-sm text-slate-600">{invoice.customer.address}</p> : null}
            {invoice.customer.email ? <p className="text-sm text-slate-600">{invoice.customer.email}</p> : null}
            {invoice.customer.taxId ? <p className="text-sm text-slate-600">Tax ID: {invoice.customer.taxId}</p> : null}
          </div>
          <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1 text-sm">
            <dt className="text-slate-500">Issued</dt>
            <dd>{formatDate(invoice.issueDate)}</dd>
            <dt className="text-slate-500">Due</dt>
            <dd className={overdue ? "font-medium text-red-700" : undefined}>{formatDate(invoice.dueDate)}</dd>
            {invoice.paidAt ? (
              <>
                <dt className="text-slate-500">Paid</dt>
                <dd>{formatDate(invoice.paidAt.toISOString().slice(0, 10))}</dd>
              </>
            ) : null}
          </dl>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-slate-200">
              <tr>
                <th className={th}>Description</th>
                <th className={`${th} text-right`}>Qty</th>
                <th className={`${th} text-right`}>Unit price</th>
                <th className={`${th} text-right`}>Tax</th>
                <th className={`${th} text-right`}>Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {totals.lines.map((line, i) => (
                <tr key={invoice.items[i].id}>
                  <td className={td}>{invoice.items[i].description}</td>
                  <td className={`${td} text-right tabular-nums`}>{line.quantity}</td>
                  <td className={`${td} text-right tabular-nums`}>{money(line.unitPriceMinor)}</td>
                  <td className={`${td} text-right tabular-nums`}>{bpsToPercentText(line.taxRateBps)}%</td>
                  <td className={`${td} text-right tabular-nums`}>{money(line.amountMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="mt-4 ml-auto w-full max-w-xs space-y-1 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-600">Subtotal</dt>
            <dd className="tabular-nums">{money(invoice.subtotalMinor)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-600">Tax</dt>
            <dd className="tabular-nums">{money(invoice.taxMinor)}</dd>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-1 text-base font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums" data-testid="invoice-total">
              {money(invoice.totalMinor)}
            </dd>
          </div>
        </dl>

        {invoice.notes ? (
          <div className="mt-6 border-t border-slate-100 pt-4">
            <h2 className="text-sm font-medium text-slate-500">Notes</h2>
            <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{invoice.notes}</p>
          </div>
        ) : null}
      </Card>
    </>
  );
}
