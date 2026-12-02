import { notFound, redirect } from "next/navigation";
import { InvoiceForm } from "@/components/invoice-form";
import { PageHeader } from "@/components/ui";
import { isInvoiceEditable } from "@/lib/workflow";
import { bpsToPercentText, minorToInput } from "@/lib/money";
import { requirePermission, toContext } from "@/server/auth";
import { ServiceError } from "@/server/errors";
import { customerOptions } from "@/server/services/customers";
import { getInvoice } from "@/server/services/invoices";

export const metadata = { title: "Edit invoice" };

export default async function EditInvoicePage({ params }) {
  const { id } = await params;
  const user = await requirePermission("invoices:write");
  const ctx = toContext(user);
  let invoice;
  try {
    invoice = await getInvoice(ctx, id);
  } catch (err) {
    if (err instanceof ServiceError) notFound();
    throw err;
  }
  if (!isInvoiceEditable(invoice.status)) redirect(`/invoices/${id}`);
  const customers = await customerOptions(ctx);

  return (
    <>
      <PageHeader title="Edit draft invoice" />
      <InvoiceForm
        invoiceId={id}
        customers={customers}
        currency={invoice.currency}
        defaults={{
          customerId: invoice.customerId,
          issueDate: invoice.issueDate,
          dueDate: invoice.dueDate,
          notes: invoice.notes ?? "",
          items: invoice.items.map((i) => ({
            description: i.description,
            quantity: String(i.quantity),
            unitPrice: minorToInput(i.unitPriceMinor),
            taxRate: bpsToPercentText(i.taxRateBps),
          })),
        }}
      />
    </>
  );
}
