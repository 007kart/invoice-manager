"use client";

import Link from "next/link";
import { useActionState } from "react";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABELS } from "@/lib/constants";
import { saveExpense } from "@/server/actions/expenses";
import { Field, FormMessage, SubmitButton, inputClass, secondaryButton } from "./form";

export function ExpenseForm({ expenseId, defaults, resubmit }) {
  const [state, action] = useActionState(saveExpense.bind(null, expenseId ?? null), {});
  const value = (name) => state.values?.[name] ?? defaults[name] ?? "";
  const invalid = (name) => Boolean(state.errors?.[name]);
  return (
    <form action={action} className="max-w-xl space-y-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm" noValidate>
      <FormMessage message={state.message} />
      <Field label="Description" htmlFor="description" errors={state.errors?.description}>
        <input id="description" name="description" defaultValue={value("description")} className={inputClass} aria-invalid={invalid("description")} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount" htmlFor="amount" errors={state.errors?.amount}>
          <input id="amount" name="amount" inputMode="decimal" placeholder="0.00" defaultValue={value("amount")} className={inputClass} aria-invalid={invalid("amount")} />
        </Field>
        <Field label="Date" htmlFor="expenseDate" errors={state.errors?.expenseDate}>
          <input id="expenseDate" name="expenseDate" type="date" defaultValue={value("expenseDate")} className={inputClass} aria-invalid={invalid("expenseDate")} />
        </Field>
        <Field label="Category" htmlFor="category" errors={state.errors?.category}>
          <select id="category" name="category" defaultValue={value("category")} className={inputClass} aria-invalid={invalid("category")}>
            <option value="">Choose a category</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {EXPENSE_CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Vendor" htmlFor="vendor" errors={state.errors?.vendor}>
          <input id="vendor" name="vendor" defaultValue={value("vendor")} className={inputClass} />
        </Field>
      </div>
      <div className="flex gap-2">
        <SubmitButton>{resubmit ? "Resubmit for approval" : expenseId ? "Save changes" : "Submit expense"}</SubmitButton>
        <Link href="/expenses" className={secondaryButton}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
