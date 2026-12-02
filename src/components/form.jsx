"use client";

import clsx from "clsx";
import { useFormStatus } from "react-dom";

export const inputClass =
  "block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-50 aria-[invalid=true]:border-red-500";

export const buttonClass =
  "inline-flex items-center justify-center rounded-md px-3.5 py-2 text-sm font-medium shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-60";
export const primaryButton = `${buttonClass} bg-teal-700 text-white hover:bg-teal-800`;
export const secondaryButton = `${buttonClass} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;
export const dangerButton = `${buttonClass} border border-red-200 bg-white text-red-700 hover:bg-red-50`;

export function SubmitButton({ children, pendingText, className }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={clsx(primaryButton, className)}>
      {pending ? (pendingText ?? "Saving…") : children}
    </button>
  );
}

export function Field({ label, htmlFor, errors, children, hint }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      {children}
      {hint && !errors?.length ? <p className="text-xs text-slate-500">{hint}</p> : null}
      {errors?.length ? (
        <p id={`${htmlFor}-error`} className="text-xs text-red-700">
          {errors[0]}
        </p>
      ) : null}
    </div>
  );
}

export function FormMessage({ message, ok }) {
  if (!message) return null;
  return (
    <p
      role={ok ? "status" : "alert"}
      className={clsx(
        "rounded-md border px-3 py-2 text-sm",
        ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800",
      )}
    >
      {message}
    </p>
  );
}
