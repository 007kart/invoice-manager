import { PageHeader } from "@/components/ui";
import { requirePermission, toContext } from "@/server/auth";
import { getOrganization } from "@/server/services/organization";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requirePermission("settings:manage");
  const org = await getOrganization(toContext(user).orgId);
  return (
    <>
      <PageHeader title="Company settings" description="These details are printed on your invoices." />
      <SettingsForm org={{ name: org.name, address: org.address ?? "", taxId: org.taxId ?? "", currency: org.currency, invoicePrefix: org.invoicePrefix }} />
    </>
  );
}
