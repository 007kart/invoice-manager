import Link from "next/link";
import { InvoiceForm } from "@/components/invoice-form";
import { primaryButton } from "@/components/form";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { addDays, todayISO } from "@/lib/dates";
import { requirePermission, toContext } from "@/server/auth";
import { customerOptions } from "@/server/services/customers";
import { getOrganization } from "@/server/services/organization";

export const metadata = { title: "New invoice" };

export default async function NewInvoicePage({ searchParams }) {
  const user = await requirePermission("invoices:write");
  const ctx = toContext(user);
  const { customer } = await searchParams;
  const [customers, org] = await Promise.all([customerOptions(ctx), getOrganization(ctx.orgId)]);
  const today = todayISO();

  return (
    <>
      <PageHeader title="New invoice" description="Saved as a draft. It gets its number when you send it." />
      {customers.length === 0 ? (
        <Card>
          <EmptyState title="Add a customer first">
            <Link href="/customers/new" className={`${primaryButton} mt-3`}>
              Add a customer
            </Link>
          </EmptyState>
        </Card>
      ) : (
        <InvoiceForm
          customers={customers}
          currency={org.currency}
          defaults={{
            customerId: typeof customer === "string" ? customer : "",
            issueDate: today,
            dueDate: addDays(today, 15),
            notes: "",
            items: [],
          }}
        />
      )}
    </>
  );
}
