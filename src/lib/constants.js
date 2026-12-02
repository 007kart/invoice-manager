export const ROLES = ["admin", "accountant"];
export const ROLE_LABELS = { admin: "Admin", accountant: "Accountant" };

export const INVOICE_STATUSES = ["draft", "sent", "paid", "void"];
export const INVOICE_STATUS_LABELS = { draft: "Draft", sent: "Sent", paid: "Paid", void: "Void" };

export const EXPENSE_STATUSES = ["pending", "approved", "rejected"];
export const EXPENSE_STATUS_LABELS = { pending: "Pending", approved: "Approved", rejected: "Rejected" };

export const EXPENSE_CATEGORIES = ["travel", "software", "office", "meals", "utilities", "marketing", "other"];
export const EXPENSE_CATEGORY_LABELS = {
  travel: "Travel",
  software: "Software",
  office: "Office",
  meals: "Meals",
  utilities: "Utilities",
  marketing: "Marketing",
  other: "Other",
};

/** Currencies the app supports. All of them have two decimal places. */
export const CURRENCIES = ["INR", "USD", "EUR", "GBP"];

export const LIMITS = {
  maxLineItems: 50,
  maxQuantity: 100_000,
  /** Largest single amount in minor units (100 million major units), which keeps sums inside bigint and JS numbers. */
  maxAmountMinor: 10_000_000_000,
  maxTaxRateBps: 10_000,
};

export const PASSWORD_MIN_LENGTH = 8;
export const LOGIN_MAX_ATTEMPTS = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const PAGE_SIZE = 20;
