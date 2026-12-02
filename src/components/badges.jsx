import clsx from "clsx";
import { EXPENSE_STATUS_LABELS, INVOICE_STATUS_LABELS } from "@/lib/constants";

const base = "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium";

const INVOICE_STYLES = {
  draft: "bg-slate-100 text-slate-700",
  sent: "bg-sky-100 text-sky-800",
  paid: "bg-emerald-100 text-emerald-800",
  void: "bg-slate-200 text-slate-500 line-through",
};

export function InvoiceStatusBadge({ status, overdue }) {
  if (overdue) return <span className={clsx(base, "bg-red-100 text-red-800")}>Overdue</span>;
  return <span className={clsx(base, INVOICE_STYLES[status])}>{INVOICE_STATUS_LABELS[status]}</span>;
}

const EXPENSE_STYLES = {
  pending: "bg-amber-100 text-amber-900",
  approved: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
};

export function ExpenseStatusBadge({ status }) {
  return <span className={clsx(base, EXPENSE_STYLES[status])}>{EXPENSE_STATUS_LABELS[status]}</span>;
}
