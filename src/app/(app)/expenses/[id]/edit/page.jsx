import { notFound } from "next/navigation";
import { ExpenseForm } from "@/components/expense-form";
import { PageHeader } from "@/components/ui";
import { minorToInput } from "@/lib/money";
import { canEditExpense } from "@/lib/workflow";
import { requirePermission, toContext } from "@/server/auth";
import { ServiceError } from "@/server/errors";
import { getExpense } from "@/server/services/expenses";
import { WithdrawExpense } from "./withdraw-expense";

export const metadata = { title: "Edit expense" };

export default async function EditExpensePage({ params }) {
  const { id } = await params;
  const user = await requirePermission("expenses:submit");
  let expense;
  try {
    expense = await getExpense(toContext(user), id);
  } catch (err) {
    if (err instanceof ServiceError) notFound();
    throw err;
  }
  if (!canEditExpense({ id: user.id }, expense).ok) notFound();

  return (
    <>
      <PageHeader
        title={expense.status === "rejected" ? "Fix and resubmit" : "Edit expense"}
        description={expense.status === "rejected" && expense.reviewNote ? `Rejected: ${expense.reviewNote}` : undefined}
        actions={<WithdrawExpense id={id} />}
      />
      <ExpenseForm
        expenseId={id}
        resubmit={expense.status === "rejected"}
        defaults={{
          description: expense.description,
          vendor: expense.vendor ?? "",
          category: expense.category,
          amount: minorToInput(expense.amountMinor),
          expenseDate: expense.expenseDate,
        }}
      />
    </>
  );
}
