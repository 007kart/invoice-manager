import { and, asc, count, eq, ilike, or } from "drizzle-orm";
import { PAGE_SIZE } from "@/lib/constants";
import { db } from "../db";
import { customers, invoices } from "../db/schema";
import { ServiceError } from "../errors";
import { logActivity } from "./activity";
import { assertCan, assertUuid, likePattern, pageOf, pageResult } from "./common";

export async function listCustomers(ctx, { search = "", page = 1 } = {}) {
  const term = search.trim();
  const where = and(
    eq(customers.orgId, ctx.orgId),
    term ? or(ilike(customers.name, likePattern(term)), ilike(customers.email, likePattern(term))) : undefined,
  );
  const current = pageOf(page);
  const [{ n }] = await db.select({ n: count() }).from(customers).where(where);
  const rows = await db
    .select()
    .from(customers)
    .where(where)
    .orderBy(asc(customers.name), asc(customers.id))
    .limit(PAGE_SIZE)
    .offset((current - 1) * PAGE_SIZE);
  return pageResult(rows, n, current, PAGE_SIZE);
}

/** Every customer, for the invoice form's dropdown. */
export async function customerOptions(ctx) {
  return db
    .select({ id: customers.id, name: customers.name })
    .from(customers)
    .where(eq(customers.orgId, ctx.orgId))
    .orderBy(asc(customers.name));
}

export async function getCustomer(ctx, id) {
  assertUuid(id, "Customer not found.");
  const [customer] = await db
    .select()
    .from(customers)
    .where(and(eq(customers.id, id), eq(customers.orgId, ctx.orgId)))
    .limit(1);
  if (!customer) throw new ServiceError("NOT_FOUND", "Customer not found.");
  return customer;
}

export async function createCustomer(ctx, input) {
  assertCan(ctx, "customers:write");
  return db.transaction(async (tx) => {
    const [customer] = await tx
      .insert(customers)
      .values({ orgId: ctx.orgId, ...input })
      .returning();
    await logActivity(tx, ctx, "customer.created", "customer", customer.id, { name: customer.name });
    return customer;
  });
}

export async function updateCustomer(ctx, id, input) {
  assertUuid(id, "Customer not found.");
  assertCan(ctx, "customers:write");
  return db.transaction(async (tx) => {
    const [customer] = await tx
      .update(customers)
      .set(input)
      .where(and(eq(customers.id, id), eq(customers.orgId, ctx.orgId)))
      .returning();
    if (!customer) throw new ServiceError("NOT_FOUND", "Customer not found.");
    await logActivity(tx, ctx, "customer.updated", "customer", id, { name: customer.name });
    return customer;
  });
}

export async function deleteCustomer(ctx, id) {
  assertUuid(id, "Customer not found.");
  assertCan(ctx, "customers:write");
  return db.transaction(async (tx) => {
    const customer = await getCustomerIn(tx, ctx, id);
    const [{ n }] = await tx
      .select({ n: count() })
      .from(invoices)
      .where(and(eq(invoices.customerId, id), eq(invoices.orgId, ctx.orgId)));
    if (n > 0) throw new ServiceError("CONFLICT", "This customer has invoices and can't be deleted.");
    await tx.delete(customers).where(eq(customers.id, id));
    await logActivity(tx, ctx, "customer.deleted", "customer", null, { name: customer.name });
  });
}

async function getCustomerIn(tx, ctx, id) {
  const [customer] = await tx
    .select()
    .from(customers)
    .where(and(eq(customers.id, id), eq(customers.orgId, ctx.orgId)))
    .limit(1);
  if (!customer) throw new ServiceError("NOT_FOUND", "Customer not found.");
  return customer;
}
