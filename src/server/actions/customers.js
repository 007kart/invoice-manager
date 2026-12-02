"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { customerSchema } from "@/lib/validation";
import { requireUser, toContext } from "../auth";
import { createCustomer, deleteCustomer, updateCustomer } from "../services/customers";
import { fieldErrors, guarded, str } from "./helpers";

function readForm(formData) {
  return { name: str(formData, "name"), email: str(formData, "email"), address: str(formData, "address"), taxId: str(formData, "taxId") };
}

export async function saveCustomer(id, _prev, formData) {
  const user = await requireUser();
  const raw = readForm(formData);
  const parsed = customerSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: raw };

  const failure = await guarded(
    () => (id ? updateCustomer(toContext(user), id, parsed.data) : createCustomer(toContext(user), parsed.data)),
    raw,
  );
  if (failure) return failure;
  revalidatePath("/customers");
  redirect("/customers");
}

export async function removeCustomer(id) {
  const user = await requireUser();
  const failure = await guarded(() => deleteCustomer(toContext(user), id));
  if (failure) return failure;
  revalidatePath("/customers");
  redirect("/customers");
}
