import { count, eq } from "drizzle-orm";
import { db } from "../db";
import { invoices, organizations } from "../db/schema";
import { ServiceError } from "../errors";
import { logActivity } from "./activity";
import { assertCan } from "./common";

export async function getOrganization(orgId) {
  const [org] = await db.select().from(organizations).where(eq(organizations.id, orgId)).limit(1);
  if (!org) throw new ServiceError("NOT_FOUND", "Company not found.");
  return org;
}

export async function updateSettings(ctx, input) {
  assertCan(ctx, "settings:manage");
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(organizations).where(eq(organizations.id, ctx.orgId)).limit(1);
    if (!current) throw new ServiceError("NOT_FOUND", "Company not found.");

    // Existing invoices are stored in the company's currency, so it is locked once any invoice exists.
    if (input.currency !== current.currency) {
      const [{ n }] = await tx.select({ n: count() }).from(invoices).where(eq(invoices.orgId, ctx.orgId));
      if (n > 0) {
        throw new ServiceError("CONFLICT", "The currency can't be changed after invoices have been created.");
      }
    }

    const [org] = await tx
      .update(organizations)
      .set({
        name: input.name,
        address: input.address,
        taxId: input.taxId,
        currency: input.currency,
        invoicePrefix: input.invoicePrefix,
      })
      .where(eq(organizations.id, ctx.orgId))
      .returning();
    await logActivity(tx, ctx, "settings.updated", "organization", ctx.orgId);
    return org;
  });
}
