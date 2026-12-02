"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { expenseSchema, reviewSchema } from "@/lib/validation";
import { requireUser, toContext } from "../auth";
import { reviewExpense, submitExpense, updateExpense, withdrawExpense } from "../services/expenses";
import { fieldErrors, guarded, str } from "./helpers";

export async function saveExpense(id, _prev, formData) {
  const user = await requireUser();
  const raw = {
    description: str(formData, "description"),
    vendor: str(formData, "vendor"),
    category: str(formData, "category"),
    amount: str(formData, "amount"),
    expenseDate: str(formData, "expenseDate"),
  };
  const parsed = expenseSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: raw };

  const failure = await guarded(
    () => (id ? updateExpense(toContext(user), id, parsed.data) : submitExpense(toContext(user), parsed.data)),
    raw,
  );
  if (failure) return failure;
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  redirect("/expenses");
}

export async function review(id, _prev, formData) {
  const user = await requireUser();
  const decision = str(formData, "decision");
  const parsed = reviewSchema.safeParse({ decision, note: str(formData, "note") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: { note: str(formData, "note") } };

  const failure = await guarded(() => reviewExpense(toContext(user), id, parsed.data), { note: parsed.data.note });
  if (failure) return failure;
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  return { ok: true, message: parsed.data.decision === "approved" ? "Expense approved." : "Expense rejected." };
}

export async function withdraw(id) {
  const user = await requireUser();
  const failure = await guarded(() => withdrawExpense(toContext(user), id));
  if (failure) return failure;
  revalidatePath("/expenses");
  revalidatePath("/dashboard");
  redirect("/expenses");
}
