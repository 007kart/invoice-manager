"use client";

import { useState, useTransition } from "react";
import { dangerButton, inputClass, secondaryButton } from "@/components/form";
import { ROLES, ROLE_LABELS } from "@/lib/constants";
import { removeUser, setRole } from "@/server/actions/team";

export function MemberActions({ id, name, role, isSelf, onlyAdmin }) {
  const [message, setMessage] = useState();
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  const run = (fn) =>
    startTransition(async () => {
      setMessage(undefined);
      const result = await fn();
      if (result?.message) setMessage(result.message);
      setConfirming(false);
    });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`role-${id}`}>
        Role for {name}
      </label>
      <select
        id={`role-${id}`}
        value={role}
        disabled={pending || (onlyAdmin && role === "admin")}
        onChange={(e) => run(() => setRole(id, e.target.value))}
        className={`${inputClass} !w-auto !py-1`}
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABELS[r]}
          </option>
        ))}
      </select>
      {!isSelf ? (
        confirming ? (
          <span role="group" aria-label={`Confirm removing ${name}`} className="flex gap-2">
            <button type="button" disabled={pending} className={dangerButton} onClick={() => run(() => removeUser(id))}>
              Remove {name}
            </button>
            <button type="button" className={secondaryButton} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </span>
        ) : (
          <button type="button" className="text-sm text-red-700 underline" onClick={() => setConfirming(true)}>
            Remove
          </button>
        )
      ) : null}
      {message ? <p role="alert" className="basis-full text-xs text-red-700">{message}</p> : null}
    </div>
  );
}
