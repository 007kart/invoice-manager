"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton, inputClass } from "@/components/form";
import { CURRENCIES } from "@/lib/constants";
import { saveSettings } from "@/server/actions/team";

export function SettingsForm({ org }) {
  const [state, action] = useActionState(saveSettings, {});
  const value = (name) => state.values?.[name] ?? org[name];
  const invalid = (name) => Boolean(state.errors?.[name]);
  return (
    <form action={action} className="max-w-xl space-y-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <Field label="Company name" htmlFor="name" errors={state.errors?.name}>
        <input id="name" name="name" defaultValue={value("name")} className={inputClass} aria-invalid={invalid("name")} />
      </Field>
      <Field label="Address" htmlFor="address" errors={state.errors?.address}>
        <textarea id="address" name="address" rows={3} defaultValue={value("address")} className={inputClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Tax ID" htmlFor="taxId" errors={state.errors?.taxId}>
          <input id="taxId" name="taxId" defaultValue={value("taxId")} className={inputClass} />
        </Field>
        <Field label="Currency" htmlFor="currency" errors={state.errors?.currency} hint="Locked once you have invoices.">
          <select id="currency" name="currency" defaultValue={value("currency")} className={inputClass}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Invoice prefix" htmlFor="invoicePrefix" errors={state.errors?.invoicePrefix} hint="For example INV gives INV-0001.">
          <input id="invoicePrefix" name="invoicePrefix" defaultValue={value("invoicePrefix")} className={inputClass} aria-invalid={invalid("invoicePrefix")} />
        </Field>
      </div>
      <SubmitButton>Save settings</SubmitButton>
    </form>
  );
}
