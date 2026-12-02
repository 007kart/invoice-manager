"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton, inputClass } from "@/components/form";
import { register } from "@/server/actions/auth";

export function RegisterForm() {
  const [state, action] = useActionState(register, {});
  const field = (name, label, props = {}) => (
    <Field label={label} htmlFor={name} errors={state.errors?.[name]} hint={props.hint}>
      <input
        id={name}
        name={name}
        defaultValue={state.values?.[name]}
        className={inputClass}
        aria-invalid={Boolean(state.errors?.[name])}
        aria-describedby={state.errors?.[name] ? `${name}-error` : undefined}
        {...props.input}
      />
    </Field>
  );
  return (
    <form action={action} className="mt-6 space-y-4" noValidate>
      <FormMessage message={state.message} />
      {field("companyName", "Company name", { input: { autoComplete: "organization" } })}
      {field("name", "Your name", { input: { autoComplete: "name" } })}
      {field("email", "Work email", { input: { type: "email", autoComplete: "email" } })}
      {field("password", "Password", { input: { type: "password", autoComplete: "new-password" }, hint: "At least 8 characters." })}
      <SubmitButton className="w-full" pendingText="Creating…">
        Create workspace
      </SubmitButton>
    </form>
  );
}
