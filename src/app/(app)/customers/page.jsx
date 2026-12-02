import Link from "next/link";
import { primaryButton } from "@/components/form";
import { Card, EmptyState, PageHeader, Pagination, SearchForm, td, th } from "@/components/ui";
import { requireUser, toContext } from "@/server/auth";
import { listCustomers } from "@/server/services/customers";

export const metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }) {
  const user = await requireUser();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const { rows, total, page, pageCount } = await listCustomers(toContext(user), { search: q, page: params.page });

  return (
    <>
      <PageHeader
        title="Customers"
        actions={
          <Link href="/customers/new" className={primaryButton}>
            Add customer
          </Link>
        }
      />
      <div className="mb-4 flex justify-end">
        <SearchForm action="/customers" defaultValue={q} placeholder="Search name or email" />
      </div>
      <Card>
        {rows.length === 0 ? (
          <EmptyState title={q ? "No customers match" : "No customers yet"}>
            {q ? "Try a different search." : "Add the people and companies you invoice."}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-200">
                <tr>
                  <th className={th}>Name</th>
                  <th className={th}>Email</th>
                  <th className={th}>Tax ID</th>
                  <th className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className={`${td} font-medium`}>
                      <Link href={`/customers/${c.id}`} className="text-teal-800 underline">
                        {c.name}
                      </Link>
                    </td>
                    <td className={td}>{c.email ?? "—"}</td>
                    <td className={td}>{c.taxId ?? "—"}</td>
                    <td className={`${td} text-right`}>
                      <Link href={`/invoices/new?customer=${c.id}`} className="text-sm text-slate-600 underline">
                        New invoice
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-2 text-xs text-slate-500">{total} customer{total === 1 ? "" : "s"}</p>
      <Pagination basePath="/customers" page={page} pageCount={pageCount} query={q ? { q } : {}} />
    </>
  );
}
