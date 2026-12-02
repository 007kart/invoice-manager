"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { dangerButton, primaryButton, secondaryButton } from "@/components/form";
import { deleteInvoiceAction, markPaidAction, sendInvoiceAction, voidInvoiceAction } from "@/server/actions/invoices";

/** The buttons that move an invoice along. Which ones show depends on its status and the user's role. */
export function InvoiceActions({ id, status, canWrite, canVoid }) {
  const [message, setMessage] = useState();
  const [confirming, setConfirming] = useState(null);
  const [pending, startTransition] = useTransition();

  function run(fn) {
    setMessage(undefined);
    setConfirming(null);
    startTransition(async () => {
      const result = await fn(id);
      if (result?.message) setMessage(result.message);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a href={`/api/invoices/${id}/pdf`} className={secondaryButton} download>
        Download PDF
      </a>
      {status === "draft" && canWrite ? (
        <>
          <Link href={`/invoices/${id}/edit`} className={secondaryButton}>
            Edit
          </Link>
          <button type="button" disabled={pending} className={primaryButton} onClick={() => run(sendInvoiceAction)}>
            Mark as sent
          </button>
          {confirming === "delete" ? (
            <span className="flex items-center gap-2" role="group" aria-label="Confirm delete">
              <button type="button" disabled={pending} className={dangerButton} onClick={() => run(deleteInvoiceAction)}>
                Delete draft
              </button>
              <button type="button" className={secondaryButton} onClick={() => setConfirming(null)}>
                Cancel
              </button>
            </span>
          ) : (
            <button type="button" className={dangerButton} onClick={() => setConfirming("delete")}>
              Delete
            </button>
          )}
        </>
      ) : null}
      {status === "sent" && canWrite ? (
        <button type="button" disabled={pending} className={primaryButton} onClick={() => run(markPaidAction)}>
          Mark as paid
        </button>
      ) : null}
      {status === "sent" && canVoid ? (
        confirming === "void" ? (
          <span className="flex items-center gap-2" role="group" aria-label="Confirm void">
            <button type="button" disabled={pending} className={dangerButton} onClick={() => run(voidInvoiceAction)}>
              Void invoice
            </button>
            <button type="button" className={secondaryButton} onClick={() => setConfirming(null)}>
              Cancel
            </button>
          </span>
        ) : (
          <button type="button" className={dangerButton} onClick={() => setConfirming("void")}>
            Void
          </button>
        )
      ) : null}
      {message ? (
        <p role="alert" className="basis-full text-sm text-red-700">
          {message}
        </p>
      ) : null}
    </div>
  );
}
