import { CustomerForm } from "@/components/customer-form";
import { PageHeader } from "@/components/ui";
import { requirePermission } from "@/server/auth";

export const metadata = { title: "Add customer" };

export default async function NewCustomerPage() {
  await requirePermission("customers:write");
  return (
    <>
      <PageHeader title="Add customer" />
      <CustomerForm defaults={{}} />
    </>
  );
}
