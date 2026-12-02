"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { LIMITS } from "@/lib/constants";
import { calculateTotals, formatMoney, parseMoney, parseTaxRate } from "@/lib/money";
import { saveInvoice } from "@/server/actions/invoices";
import { Field, FormMessage, SubmitButton, inputClass, secondaryButton } from "./form";

let nextKey = 0;
const blankLine = (taxRate = "0") => ({ key: nextKey++, description: "", quantity: "1", unitPrice: "", taxRate });

/** Totals shown while typing. Lines that can't be parsed yet count as zero. */
function previewTotals(lines) {
  return calculateTotals(
    lines.map((l) => ({
      quantity: /^\d+$/.test(l.quantity.trim()) ? Number(l.quantity) : 0,
      unitPriceMinor: parseMoney(l.unitPrice) ?? 0,
      taxRateBps: parseTaxRate(l.taxRate) ?? 0,
    })),
  );
}

export function InvoiceForm({ invoiceId, customers, currency, defaults }) {
  const [state, action] = useActionState(saveInvoice.bind(null, invoiceId ?? null), {});
  const [lines, setLines] = useState(() => {
    const initial = state.values?.items ?? defaults.items;
    return initial.length > 0 ? initial.map((i) => ({ key: nextKey++, ...i })) : [blankLine()];
  });
  const totals = previewTotals(lines);
  const update = (key, field, value) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, [field]: value } : l)));
  const itemsJson = JSON.stringify(lines.map(({ description, quantity, unitPrice, taxRate }) => ({ description, quantity, unitPrice, taxRate })));
  const value = (name) => state.values?.[name] ?? defaults[name];

  return (
    <form action={action} className="space-y-6" noValidate>
      <FormMessage message={state.message} />
      <input type="hidden" name="items" value={itemsJson} />

      <div className="grid gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-3">
        <Field label="Customer" htmlFor="customerId" errors={state.errors?.customerId}>
          <select id="customerId" name="customerId" defaultValue={value("customerId")} className={inputClass} aria-invalid={Boolean(state.errors?.customerId)}>
            <option value="">Choose a customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Issue date" htmlFor="issueDate" errors={state.errors?.issueDate}>
          <input id="issueDate" name="issueDate" type="date" defaultValue={value("issueDate")} className={inputClass} aria-invalid={Boolean(state.errors?.issueDate)} />
        </Field>
        <Field label="Due date" htmlFor="dueDate" errors={state.errors?.dueDate}>
          <input id="dueDate" name="dueDate" type="date" defaultValue={value("dueDate")} className={inputClass} aria-invalid={Boolean(state.errors?.dueDate)} />
        </Field>
      </div>

      <fieldset className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
        <legend className="px-1 text-sm font-semibold">Line items</legend>
        <div className="hidden grid-cols-[1fr_5rem_8rem_6rem_2rem] gap-2 px-0.5 pb-1 text-xs font-medium text-slate-500 sm:grid">
          <span>Description</span>
          <span>Qty</span>
          <span>Unit price</span>
          <span>Tax %</span>
          <span />
        </div>
        <ul className="space-y-3 sm:space-y-2">
          {lines.map((line, index) => (
            <li key={line.key} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_5rem_8rem_6rem_2rem]">
              <input aria-label={`Description, line ${index + 1}`} placeholder="What was provided" value={line.description} onChange={(e) => update(line.key, "description", e.target.value)} className={`${inputClass} col-span-2 sm:col-span-1`} />
              <input aria-label={`Quantity, line ${index + 1}`} inputMode="numeric" value={line.quantity} onChange={(e) => update(line.key, "quantity", e.target.value)} className={inputClass} />
              <input aria-label={`Unit price, line ${index + 1}`} inputMode="decimal" placeholder="0.00" value={line.unitPrice} onChange={(e) => update(line.key, "unitPrice", e.target.value)} className={inputClass} />
              <input aria-label={`Tax rate percent, line ${index + 1}`} inputMode="decimal" value={line.taxRate} onChange={(e) => update(line.key, "taxRate", e.target.value)} className={inputClass} />
              <button
                type="button"
                aria-label={`Remove line ${index + 1}`}
                disabled={lines.length === 1}
                onClick={() => setLines((ls) => ls.filter((l) => l.key !== line.key))}
                className="rounded-md text-slate-500 hover:bg-slate-100 hover:text-red-700 disabled:opacity-30"
              >
                <span aria-hidden>×</span>
              </button>
            </li>
          ))}
        </ul>
        {state.errors?.items ? <p className="mt-2 text-xs text-red-700" role="alert">{state.errors.items[0]}</p> : null}
        <button
          type="button"
          onClick={() => setLines((ls) => [...ls, blankLine(ls.at(-1)?.taxRate ?? "0")])}
          disabled={lines.length >= LIMITS.maxLineItems}
          className={`${secondaryButton} mt-3`}
        >
          Add line
        </button>

        <dl role="group" className="mt-5 ml-auto w-full max-w-xs space-y-1 text-sm" aria-label="Invoice totals">
          <div className="flex justify-between">
            <dt className="text-slate-600">Subtotal</dt>
            <dd className="tabular-nums">{formatMoney(totals.subtotalMinor, currency)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-600">Tax</dt>
            <dd className="tabular-nums">{formatMoney(totals.taxMinor, currency)}</dd>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-1 text-base font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums" data-testid="form-total">{formatMoney(totals.totalMinor, currency)}</dd>
          </div>
        </dl>
      </fieldset>

      <Field label="Notes" htmlFor="notes" errors={state.errors?.notes} hint="Shown on the invoice, for example payment instructions.">
        <textarea id="notes" name="notes" rows={3} defaultValue={value("notes")} className={inputClass} />
      </Field>

      <div className="flex gap-2">
        <SubmitButton pendingText="Saving…">{invoiceId ? "Save draft" : "Create draft"}</SubmitButton>
        <Link href={invoiceId ? `/invoices/${invoiceId}` : "/invoices"} className={secondaryButton}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
