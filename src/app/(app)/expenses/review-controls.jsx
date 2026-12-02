"use client";

import { useActionState, useState } from "react";
import { dangerButton, primaryButton } from "@/components/form";
import { review } from "@/server/actions/expenses";

/** Approve or reject a pending expense. Rejecting needs a note; it is shown to the submitter. */
export function ReviewControls({ id, description }) {
  const [state, action, pending] = useActionState(review.bind(null, id), {});
  const [note, setNote] = useState("");

  if (state.ok) return <p role="status" className="text-sm text-emerald-800">{state.message}</p>;

  return (
    <form action={action} className="flex flex-col gap-2 sm:min-w-64" noValidate>
      <label className="sr-only" htmlFor={`note-${id}`}>
        Note for {description}
      </label>
      <input
        id={`note-${id}`}
        name="note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Note (needed to reject)"
        aria-invalid={Boolean(state.errors?.note)}
        className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm aria-[invalid=true]:border-red-500"
      />
      <div className="flex gap-2">
        <button type="submit" name="decision" value="approved" disabled={pending} className={`${primaryButton} !px-3 !py-1.5`} aria-label={`Approve "${description}"`}>
          Approve
        </button>
        <button type="submit" name="decision" value="rejected" disabled={pending} className={`${dangerButton} !px-3 !py-1.5`} aria-label={`Reject "${description}"`}>
          Reject
        </button>
      </div>
      {state.errors?.note ? <p role="alert" className="text-xs text-red-700">{state.errors.note[0]}</p> : null}
      {state.message && !state.ok ? <p role="alert" className="text-xs text-red-700">{state.message}</p> : null}
    </form>
  );
}
