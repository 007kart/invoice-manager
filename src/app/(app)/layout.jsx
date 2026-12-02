import Link from "next/link";
import { can } from "@/lib/permissions";
import { ROLE_LABELS } from "@/lib/constants";
import { initials } from "@/lib/format";
import { logout } from "@/server/actions/auth";
import { requireUser } from "@/server/auth";

export default async function AppLayout({ children }) {
  const user = await requireUser();
  const links = [
    ["/dashboard", "Dashboard"],
    ["/invoices", "Invoices"],
    ["/expenses", "Expenses"],
    ["/customers", "Customers"],
    ...(can(user.role, "team:manage") ? [["/team", "Team"]] : []),
    ...(can(user.role, "settings:manage") ? [["/settings", "Settings"]] : []),
  ];

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            <Link href="/dashboard" className="text-lg font-semibold tracking-tight">
              Ledger<span className="text-teal-700">ly</span>
            </Link>
            <nav aria-label="Main" className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium text-slate-600">
              {links.map(([href, label]) => (
                <Link key={href} href={href} className="hover:text-slate-900">
                  {label}
                </Link>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-sm font-medium leading-tight" data-testid="current-user">
                {user.name}
              </p>
              <p className="text-xs text-slate-500" data-testid="current-company">
                {ROLE_LABELS[user.role]} at {user.orgName}
              </p>
            </div>
            <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-100 text-xs font-semibold text-teal-800">
              {initials(user.name)}
            </span>
            <form action={logout}>
              <button type="submit" className="text-sm text-slate-500 hover:text-slate-900">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
