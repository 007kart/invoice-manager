import { notFound } from "next/navigation";
import { CustomerForm } from "@/components/customer-form";
import { PageHeader } from "@/components/ui";
import { requirePermission, toContext } from "@/server/auth";
import { ServiceError } from "@/server/errors";
import { getCustomer } from "@/server/services/customers";
import { DeleteCustomer } from "./delete-customer";

export const metadata = { title: "Customer" };

export default async function CustomerPage({ params }) {
  const { id } = await params;
  const user = await requirePermission("customers:write");
  let customer;
  try {
    customer = await getCustomer(toContext(user), id);
  } catch (err) {
    if (err instanceof ServiceError) notFound();
    throw err;
  }
  return (
    <>
      <PageHeader title={customer.name} actions={<DeleteCustomer id={id} />} />
      <CustomerForm customerId={id} defaults={customer} />
    </>
  );
}
