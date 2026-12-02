import { describe, expect, it } from "vitest";
import { createUserSchema, customerSchema, expenseSchema, invoiceSchema, loginSchema, registerSchema, reviewSchema, settingsSchema } from "@/lib/validation";

const uuid = "123e4567-e89b-42d3-a456-426614174000";
const line = { description: "Design work", quantity: "2", unitPrice: "1,500.50", taxRate: "18" };
const invoice = { customerId: uuid, issueDate: "2026-03-01", dueDate: "2026-03-16", notes: "  Thanks  ", items: [line] };
const messages = (result) => (result.success ? [] : result.error.issues.map((i) => i.message));

describe("auth schemas", () => {
  it("normalises the email on login and register", () => {
    expect(loginSchema.parse({ email: "  Ana@Example.COM ", password: "x" }).email).toBe("ana@example.com");
    const r = registerSchema.parse({ companyName: " Acme ", name: " Ana ", email: "ANA@x.io", password: "longenough" });
    expect(r).toEqual({ companyName: "Acme", name: "Ana", email: "ana@x.io", password: "longenough" });
  });

  it("rejects short passwords and bad emails", () => {
    expect(messages(registerSchema.safeParse({ companyName: "A", name: "B", email: "nope", password: "short" }))).toEqual(
      expect.arrayContaining(["Enter a valid email address.", "Password must be at least 8 characters."]),
    );
  });

  it("only accepts the two known roles", () => {
    const base = { name: "N", email: "n@x.io", password: "longenough" };
    expect(createUserSchema.safeParse({ ...base, role: "accountant" }).success).toBe(true);
    expect(createUserSchema.safeParse({ ...base, role: "superuser" }).success).toBe(false);
  });
});

describe("customerSchema", () => {
  it("turns blank optional fields into null", () => {
    expect(customerSchema.parse({ name: " Acme ", email: "", address: "  ", taxId: "" })).toEqual({ name: "Acme", email: null, address: null, taxId: null });
  });

  it("validates a present email", () => {
    expect(customerSchema.safeParse({ name: "A", email: "bad", address: "", taxId: "" }).success).toBe(false);
  });
});

describe("invoiceSchema", () => {
  it("parses amounts into integers", () => {
    const result = invoiceSchema.parse(invoice);
    expect(result.items).toEqual([{ description: "Design work", quantity: 2, unitPriceMinor: 150_050, taxRateBps: 1800 }]);
    expect(result.notes).toBe("Thanks");
  });

  it("needs a customer, valid dates and at least one line", () => {
    expect(invoiceSchema.safeParse({ ...invoice, customerId: "" }).success).toBe(false);
    expect(invoiceSchema.safeParse({ ...invoice, issueDate: "2026-02-30" }).success).toBe(false);
    expect(messages(invoiceSchema.safeParse({ ...invoice, items: [] }))).toContain("Add at least one line item.");
  });

  it("rejects a due date before the issue date", () => {
    expect(messages(invoiceSchema.safeParse({ ...invoice, dueDate: "2026-02-28" }))).toContain("Due date can't be before the issue date.");
    expect(invoiceSchema.safeParse({ ...invoice, dueDate: "2026-03-01" }).success).toBe(true);
  });

  it.each([
    ["a blank description", { description: " " }],
    ["a zero quantity", { quantity: "0" }],
    ["a fractional quantity", { quantity: "1.5" }],
    ["a text quantity", { quantity: "two" }],
    ["a negative price", { unitPrice: "-5" }],
    ["a price with 3 decimals", { unitPrice: "1.234" }],
    ["a tax rate over 100", { taxRate: "101" }],
    ["a line total over the limit", { quantity: "100000", unitPrice: "1000000" }],
  ])("rejects %s", (_name, patch) => {
    expect(invoiceSchema.safeParse({ ...invoice, items: [{ ...line, ...patch }] }).success).toBe(false);
  });

  it("limits the number of lines", () => {
    expect(invoiceSchema.safeParse({ ...invoice, items: Array(50).fill(line) }).success).toBe(true);
    expect(invoiceSchema.safeParse({ ...invoice, items: Array(51).fill(line) }).success).toBe(false);
  });
});

describe("expenseSchema", () => {
  const expense = { description: "Train ticket", vendor: " IRCTC ", category: "travel", amount: "320.00", expenseDate: "2026-03-02" };

  it("parses a valid expense", () => {
    expect(expenseSchema.parse(expense)).toEqual({ description: "Train ticket", vendor: "IRCTC", category: "travel", amount: 32_000, expenseDate: "2026-03-02" });
  });

  it("rejects zero amounts, unknown categories and bad dates", () => {
    expect(expenseSchema.safeParse({ ...expense, amount: "0" }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...expense, amount: "abc" }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...expense, category: "yachts" }).success).toBe(false);
    expect(expenseSchema.safeParse({ ...expense, expenseDate: "yesterday" }).success).toBe(false);
  });
});

describe("reviewSchema", () => {
  it("requires a note to reject but not to approve", () => {
    expect(reviewSchema.safeParse({ decision: "approved", note: "" }).success).toBe(true);
    expect(reviewSchema.safeParse({ decision: "rejected", note: "  " }).success).toBe(false);
    expect(reviewSchema.safeParse({ decision: "rejected", note: "Missing receipt" }).success).toBe(true);
    expect(reviewSchema.safeParse({ decision: "pending", note: "" }).success).toBe(false);
  });
});

describe("settingsSchema", () => {
  const base = { name: "Acme", address: "", taxId: "", currency: "INR", invoicePrefix: "inv" };

  it("upper-cases the invoice prefix", () => {
    expect(settingsSchema.parse(base).invoicePrefix).toBe("INV");
  });

  it("rejects odd prefixes and unsupported currencies", () => {
    expect(settingsSchema.safeParse({ ...base, invoicePrefix: "A-B" }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base, invoicePrefix: "" }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base, invoicePrefix: "TOOLONGPREFIX" }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base, currency: "BTC" }).success).toBe(false);
  });
});
