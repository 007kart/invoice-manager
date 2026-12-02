"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { invoiceSchema } from "@/lib/validation";
import { requireUser, toContext } from "../auth";
import {
  createInvoice,
  deleteDraftInvoice,
  markInvoicePaid,
  sendInvoice,
  updateDraftInvoice,
  voidInvoice,
} from "../services/invoices";
import { fieldErrors, guarded, str } from "./helpers";

function readItems(formData) {
  try {
    const items = JSON.parse(str(formData, "items") || "[]");
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

/** Saves a draft invoice (creates it when `id` is null). The line items arrive as JSON from the form. */
export async function saveInvoice(id, _prev, formData) {
  const user = await requireUser();
  const items = readItems(formData);
  const values = {
    customerId: str(formData, "customerId"),
    issueDate: str(formData, "issueDate"),
    dueDate: str(formData, "dueDate"),
    notes: str(formData, "notes"),
    items,
  };
  const parsed = invoiceSchema.safeParse({
    ...values,
    items: items.map((i) => ({
      description: String(i?.description ?? ""),
      quantity: String(i?.quantity ?? ""),
      unitPrice: String(i?.unitPrice ?? ""),
      taxRate: String(i?.taxRate ?? ""),
    })),
  });
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    // Errors inside a line item come back as the key "items.0.field"; collapse them into one message.
    const lineIssue = parsed.error.issues.find((issue) => issue.path[0] === "items" && issue.path.length > 1);
    if (lineIssue) errors.items = [`Line ${Number(lineIssue.path[1]) + 1}: ${lineIssue.message}`];
    return { errors, values };
  }

  let invoice;
  const failure = await guarded(async () => {
    invoice = id ? await updateDraftInvoice(toContext(user), id, parsed.data) : await createInvoice(toContext(user), parsed.data);
  }, values);
  if (failure) return failure;
  revalidatePath("/invoices");
  redirect(`/invoices/${invoice.id}`);
}

function statusAction(service) {
  return async function action(id) {
    const user = await requireUser();
    const failure = await guarded(() => service(toContext(user), id));
    revalidatePath("/invoices");
    revalidatePath(`/invoices/${id}`);
    revalidatePath("/dashboard");
    return failure ?? { ok: true };
  };
}

export const sendInvoiceAction = statusAction((ctx, id) => sendInvoice(ctx, id));
export const markPaidAction = statusAction((ctx, id) => markInvoicePaid(ctx, id));
export const voidInvoiceAction = statusAction((ctx, id) => voidInvoice(ctx, id));

export async function deleteInvoiceAction(id) {
  const user = await requireUser();
  const failure = await guarded(() => deleteDraftInvoice(toContext(user), id));
  if (failure) return failure;
  revalidatePath("/invoices");
  redirect("/invoices");
}
