"use client";

import { useState, useTransition } from "react";
import { dangerButton, secondaryButton } from "@/components/form";
import { withdraw } from "@/server/actions/expenses";

export function WithdrawExpense({ id }) {
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-2">
      {confirming ? (
        <span role="group" aria-label="Confirm withdraw" className="flex gap-2">
          <button
            type="button"
            disabled={pending}
            className={dangerButton}
            onClick={() =>
              startTransition(async () => {
                const result = await withdraw(id);
                if (result?.message) setMessage(result.message);
              })
            }
          >
            Withdraw expense
          </button>
          <button type="button" className={secondaryButton} onClick={() => setConfirming(false)}>
            Cancel
          </button>
        </span>
      ) : (
        <button type="button" className={dangerButton} onClick={() => setConfirming(true)}>
          Withdraw
        </button>
      )}
      {message ? <p role="alert" className="basis-full text-sm text-red-700">{message}</p> : null}
    </div>
  );
}
