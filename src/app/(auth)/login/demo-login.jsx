"use client";

import { useState, useTransition } from "react";
import { DEMO_ACCOUNTS } from "@/lib/demo";
import { demoLogin } from "@/server/actions/auth";

export function DemoLogin() {
  const [message, setMessage] = useState();
  const [pending, startTransition] = useTransition();

  function signIn(kind) {
    startTransition(async () => {
      const result = await demoLogin(kind);
      if (result?.message) setMessage(result.message);
    });
  }

  return (
    <div className="mt-6 border-t border-slate-200 pt-5">
      <p className="text-sm font-medium text-slate-700">Try the demo</p>
      <p className="mt-0.5 text-xs text-slate-500">One click, no password. The data is fictional.</p>
      <div className="mt-3 grid gap-2">
        {Object.entries(DEMO_ACCOUNTS).map(([kind, account]) => (
          <button
            key={kind}
            type="button"
            disabled={pending}
            onClick={() => signIn(kind)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-left text-sm hover:bg-slate-50 disabled:opacity-60"
          >
            {account.label}
          </button>
        ))}
      </div>
      {message ? <p role="alert" className="mt-2 text-xs text-red-700">{message}</p> : null}
    </div>
  );
}
