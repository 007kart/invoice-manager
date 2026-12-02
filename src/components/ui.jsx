import clsx from "clsx";
import Link from "next/link";

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 text-sm text-slate-600">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Card({ children, className, as: Tag = "section", ...rest }) {
  return (
    <Tag className={clsx("rounded-lg border border-slate-200 bg-white shadow-sm", className)} {...rest}>
      {children}
    </Tag>
  );
}

export function EmptyState({ title, children }) {
  return (
    <div className="px-4 py-12 text-center">
      <p className="font-medium text-slate-900">{title}</p>
      {children ? <div className="mt-1 text-sm text-slate-600">{children}</div> : null}
    </div>
  );
}

/** Status tabs that filter a list through the `status` query parameter. */
export function FilterTabs({ basePath, current, tabs, extraQuery = {} }) {
  const href = (value) => {
    const q = new URLSearchParams(extraQuery);
    if (value) q.set("status", value);
    const qs = q.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  return (
    <nav aria-label="Filter by status" className="flex flex-wrap gap-1.5">
      {tabs.map((tab) => {
        const active = (current ?? "") === tab.value;
        return (
          <Link
            key={tab.value}
            href={href(tab.value)}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "rounded-full px-3 py-1 text-sm font-medium",
              active ? "bg-teal-700 text-white" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100",
            )}
          >
            {tab.label}
            {tab.count !== undefined ? <span className="ml-1.5 opacity-70">{tab.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

export function Pagination({ basePath, page, pageCount, query = {} }) {
  if (pageCount <= 1) return null;
  const href = (p) => {
    const q = new URLSearchParams(query);
    if (p > 1) q.set("page", String(p));
    const qs = q.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const link = "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50";
  return (
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm text-slate-600">
      <span>
        Page {page} of {pageCount}
      </span>
      <span className="flex gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} className={link}>
            Previous
          </Link>
        ) : null}
        {page < pageCount ? (
          <Link href={href(page + 1)} className={link}>
            Next
          </Link>
        ) : null}
      </span>
    </nav>
  );
}

export function SearchForm({ action, defaultValue, placeholder, hidden = {} }) {
  return (
    <form action={action} role="search" className="flex gap-2">
      {Object.entries(hidden).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <input
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-64 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
      />
      <button type="submit" className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
        Search
      </button>
    </form>
  );
}

export const th = "px-4 py-2.5 text-left text-xs font-semibold text-slate-500";
export const td = "px-4 py-3 text-sm";
