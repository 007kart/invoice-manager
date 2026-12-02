"use client";

import { useState, useTransition } from "react";
import { dangerButton, secondaryButton } from "@/components/form";
import { removeCustomer } from "@/server/actions/customers";

export function DeleteCustomer({ id }) {
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState();
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <div className="flex flex-col items-end gap-1">
        <button type="button" className={dangerButton} onClick={() => setConfirming(true)}>
          Delete
        </button>
        {message ? <p role="alert" className="text-sm text-red-700">{message}</p> : null}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Confirm delete">
      <button
        type="button"
        disabled={pending}
        className={dangerButton}
        onClick={() =>
          startTransition(async () => {
            const result = await removeCustomer(id);
            if (result?.message) {
              setMessage(result.message);
              setConfirming(false);
            }
          })
        }
      >
        Delete customer
      </button>
      <button type="button" className={secondaryButton} onClick={() => setConfirming(false)}>
        Cancel
      </button>
      {message ? <p role="alert" className="basis-full text-sm text-red-700">{message}</p> : null}
    </div>
  );
}
