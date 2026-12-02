"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveCustomer } from "@/server/actions/customers";
import { Field, FormMessage, SubmitButton, inputClass, secondaryButton } from "./form";

export function CustomerForm({ customerId, defaults }) {
  const [state, action] = useActionState(saveCustomer.bind(null, customerId ?? null), {});
  const value = (name) => state.values?.[name] ?? defaults[name] ?? "";
  const input = (name, label, props = {}) => (
    <Field label={label} htmlFor={name} errors={state.errors?.[name]} hint={props.hint}>
      {props.textarea ? (
        <textarea id={name} name={name} rows={3} defaultValue={value(name)} className={inputClass} aria-invalid={Boolean(state.errors?.[name])} />
      ) : (
        <input id={name} name={name} type={props.type ?? "text"} defaultValue={value(name)} className={inputClass} aria-invalid={Boolean(state.errors?.[name])} />
      )}
    </Field>
  );
  return (
    <form action={action} className="max-w-xl space-y-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm" noValidate>
      <FormMessage message={state.message} />
      {input("name", "Customer name")}
      {input("email", "Email", { type: "email" })}
      {input("address", "Address", { textarea: true })}
      {input("taxId", "Tax ID", { hint: "For example a GSTIN or VAT number. Printed on invoices." })}
      <div className="flex gap-2">
        <SubmitButton>{customerId ? "Save changes" : "Add customer"}</SubmitButton>
        <Link href="/customers" className={secondaryButton}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
