import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { db, pool } from "@/server/db";
import { organizations } from "@/server/db/schema";
import { createCustomer } from "@/server/services/customers";
import { createInvoice } from "@/server/services/invoices";
import { createTeamMember, registerCompany } from "@/server/services/users";

export { db, pool };

export async function resetDb() {
  await db.execute(sql`truncate table ${organizations} restart identity cascade`);
  await db.execute(sql`truncate table login_attempts`);
}

const ctxOf = (user) => ({ userId: user.id, orgId: user.orgId, role: user.role });
const unique = () => randomUUID().slice(0, 8);

/** A company with an admin and an accountant, each with a ready-to-use service context. */
export async function makeCompany(name = `Company ${unique()}`) {
  const admin = await registerCompany({ companyName: name, name: `Admin ${unique()}`, email: `admin-${unique()}@example.com`, password: "password-123" });
  const accountant = await createTeamMember(ctxOf(admin), {
    name: `Accountant ${unique()}`,
    email: `acc-${unique()}@example.com`,
    password: "password-123",
    role: "accountant",
  });
  return { orgId: admin.orgId, admin, accountant, adminCtx: ctxOf(admin), accountantCtx: ctxOf(accountant) };
}

export const lineInput = (overrides = {}) => ({ description: "Consulting", quantity: 2, unitPriceMinor: 100_000, taxRateBps: 1800, ...overrides });

export const invoiceInput = (customerId, overrides = {}) => ({
  customerId,
  issueDate: "2026-03-01",
  dueDate: "2026-03-16",
  notes: null,
  items: [lineInput()],
  ...overrides,
});

export const customerInput = (overrides = {}) => ({ name: `Customer ${unique()}`, email: null, address: null, taxId: null, ...overrides });

export const expenseInput = (overrides = {}) => ({
  description: "Train ticket",
  vendor: null,
  category: "travel",
  amount: 32_000,
  expenseDate: "2026-03-02",
  ...overrides,
});

export async function makeCustomer(ctx, overrides) {
  return createCustomer(ctx, customerInput(overrides));
}

/** A draft invoice for a fresh customer. */
export async function makeDraft(ctx, overrides = {}) {
  const customer = await makeCustomer(ctx);
  const invoice = await createInvoice(ctx, invoiceInput(customer.id, overrides));
  return { customer, invoice };
}
