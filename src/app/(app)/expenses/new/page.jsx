import { ExpenseForm } from "@/components/expense-form";
import { PageHeader } from "@/components/ui";
import { todayISO } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { requirePermission } from "@/server/auth";

export const metadata = { title: "New expense" };

export default async function NewExpensePage() {
  const user = await requirePermission("expenses:submit");
  return (
    <>
      <PageHeader
        title="New expense"
        description={can(user.role, "expenses:review") ? "As an admin, your own expenses are approved when you save them." : "An admin will review it before it counts in reports."}
      />
      <ExpenseForm defaults={{ expenseDate: todayISO() }} />
    </>
  );
}
