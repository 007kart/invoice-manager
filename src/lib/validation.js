import * as z from "zod";
import {
  CURRENCIES,
  EXPENSE_CATEGORIES,
  LIMITS,
  PASSWORD_MIN_LENGTH,
  ROLES,
} from "./constants";
import { isValidISODate } from "./dates";
import { parseMoney, parseTaxRate } from "./money";

const trimmed = (max, label) =>
  z.string().trim().min(1, `${label} is required.`).max(max, `${label} must be ${max} characters or fewer.`);

const optionalText = (max, label) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Email is required.")
  .max(254, "Email is too long.")
  .pipe(z.email("Enter a valid email address."));

const password = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(200, "Password is too long.");

const isoDate = (label) => z.string().refine(isValidISODate, `${label} must be a valid date.`);

export const loginSchema = z.object({ email, password: z.string().min(1, "Password is required.") });

export const registerSchema = z.object({
  companyName: trimmed(100, "Company name"),
  name: trimmed(100, "Your name"),
  email,
  password,
});

export const createUserSchema = z.object({
  name: trimmed(100, "Name"),
  email,
  password,
  role: z.enum(ROLES, "Choose a role."),
});

export const customerSchema = z.object({
  name: trimmed(120, "Customer name"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "Email is too long.")
    .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address.")
    .transform((v) => (v === "" ? null : v)),
  address: optionalText(300, "Address"),
  taxId: optionalText(30, "Tax ID"),
});

export const settingsSchema = z.object({
  name: trimmed(100, "Company name"),
  address: optionalText(300, "Address"),
  taxId: optionalText(30, "Tax ID"),
  currency: z.enum(CURRENCIES, "Choose a currency."),
  invoicePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,8}$/, "Use 1 to 8 letters or digits for the invoice prefix."),
});

// ---- Invoices

/** A line as typed into the form: strings for the amounts, parsed into integers here. */
export const lineItemSchema = z
  .object({
    description: trimmed(200, "Description"),
    quantity: z
      .union([z.string(), z.number()])
      .transform((v) => (typeof v === "number" ? v : /^\d+$/.test(String(v).trim()) ? Number(v) : NaN))
      .refine((v) => Number.isInteger(v) && v >= 1 && v <= LIMITS.maxQuantity, `Quantity must be a whole number from 1 to ${LIMITS.maxQuantity}.`),
    unitPrice: z.string().transform((v, ctx) => {
      const minor = parseMoney(v);
      if (minor === null) {
        ctx.addIssue({ code: "custom", message: "Enter the price as a number, for example 1200.50." });
        return z.NEVER;
      }
      return minor;
    }),
    taxRate: z.string().transform((v, ctx) => {
      const bps = parseTaxRate(v);
      if (bps === null) {
        ctx.addIssue({ code: "custom", message: "Tax rate must be between 0 and 100." });
        return z.NEVER;
      }
      return bps;
    }),
  })
  .refine((l) => l.quantity * l.unitPrice <= LIMITS.maxAmountMinor, {
    message: "This line total is too large.",
    path: ["unitPrice"],
  })
  .transform((l) => ({
    description: l.description,
    quantity: l.quantity,
    unitPriceMinor: l.unitPrice,
    taxRateBps: l.taxRate,
  }));

export const invoiceSchema = z
  .object({
    customerId: z.uuid("Choose a customer."),
    issueDate: isoDate("Issue date"),
    dueDate: isoDate("Due date"),
    notes: optionalText(1000, "Notes"),
    items: z
      .array(lineItemSchema)
      .min(1, "Add at least one line item.")
      .max(LIMITS.maxLineItems, `Use at most ${LIMITS.maxLineItems} line items.`),
  })
  .refine((v) => v.dueDate >= v.issueDate, { message: "Due date can't be before the issue date.", path: ["dueDate"] });

// ---- Expenses

export const expenseSchema = z.object({
  description: trimmed(200, "Description"),
  vendor: optionalText(100, "Vendor"),
  category: z.enum(EXPENSE_CATEGORIES, "Choose a category."),
  amount: z.string().transform((v, ctx) => {
    const minor = parseMoney(v);
    if (minor === null || minor <= 0 || minor > LIMITS.maxAmountMinor) {
      ctx.addIssue({ code: "custom", message: "Enter an amount greater than zero, for example 2499.00." });
      return z.NEVER;
    }
    return minor;
  }),
  expenseDate: isoDate("Expense date"),
});

export const reviewSchema = z
  .object({
    decision: z.enum(["approved", "rejected"]),
    note: z.string().trim().max(500, "Note must be 500 characters or fewer."),
  })
  .refine((v) => v.decision === "approved" || v.note !== "", {
    message: "Add a short note so the submitter knows why it was rejected.",
    path: ["note"],
  });
