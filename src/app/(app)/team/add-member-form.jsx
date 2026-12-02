"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton, inputClass } from "@/components/form";
import { ROLES, ROLE_LABELS } from "@/lib/constants";
import { addMember } from "@/server/actions/team";

export function AddMemberForm() {
  const [state, action] = useActionState(addMember, {});
  // A key on the form resets the fields after a successful add.
  return (
    <form key={state.ok ? state.message : "form"} action={action} className="max-w-xl space-y-4 rounded-lg border border-slate-200 bg-white p-5 shadow-sm" noValidate>
      <FormMessage message={state.message} ok={state.ok} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="name" errors={state.errors?.name}>
          <input id="name" name="name" defaultValue={state.values?.name} className={inputClass} aria-invalid={Boolean(state.errors?.name)} />
        </Field>
        <Field label="Email" htmlFor="email" errors={state.errors?.email}>
          <input id="email" name="email" type="email" defaultValue={state.values?.email} className={inputClass} aria-invalid={Boolean(state.errors?.email)} />
        </Field>
        <Field label="Temporary password" htmlFor="password" errors={state.errors?.password} hint="At least 8 characters.">
          <input id="password" name="password" type="password" autoComplete="new-password" className={inputClass} aria-invalid={Boolean(state.errors?.password)} />
        </Field>
        <Field label="Role" htmlFor="role" errors={state.errors?.role}>
          <select id="role" name="role" defaultValue={state.values?.role ?? "accountant"} className={inputClass}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <SubmitButton>Add member</SubmitButton>
    </form>
  );
}
