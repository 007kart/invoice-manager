import { Card, PageHeader, td, th } from "@/components/ui";
import { formatDate } from "@/lib/dates";
import { requirePermission, toContext } from "@/server/auth";
import { listTeam } from "@/server/services/users";
import { AddMemberForm } from "./add-member-form";
import { MemberActions } from "./member-actions";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  const user = await requirePermission("team:manage");
  const members = await listTeam(toContext(user));
  const admins = members.filter((m) => m.role === "admin").length;

  return (
    <>
      <PageHeader title="Team" description="Admins manage the company and approve expenses. Accountants create invoices and submit expenses." />
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-slate-200">
              <tr>
                <th className={th}>Name</th>
                <th className={th}>Email</th>
                <th className={th}>Role</th>
                <th className={th}>Joined</th>
                <th className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className={`${td} font-medium`}>
                    {m.name}
                    {m.id === user.id ? <span className="ml-2 text-xs font-normal text-slate-500">(you)</span> : null}
                  </td>
                  <td className={td}>{m.email}</td>
                  <td className={td}>
                    <MemberActions id={m.id} name={m.name} role={m.role} isSelf={m.id === user.id} onlyAdmin={m.role === "admin" && admins <= 1} />
                  </td>
                  <td className={td}>{formatDate(m.createdAt.toISOString().slice(0, 10))}</td>
                  <td className={td} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <h2 className="mb-3 mt-8 text-lg font-semibold">Add a team member</h2>
      <AddMemberForm />
    </>
  );
}
