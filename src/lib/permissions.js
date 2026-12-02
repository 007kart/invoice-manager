/**
 * What each role may do. Admins run the company; accountants do the day-to-day bookkeeping.
 * Both can create invoices and submit expenses, but only admins approve expenses, void invoices,
 * manage the team and change company settings.
 */
const PERMISSIONS = {
  admin: new Set([
    "customers:write",
    "invoices:write",
    "invoices:void",
    "expenses:submit",
    "expenses:review",
    "reports:view",
    "team:manage",
    "settings:manage",
  ]),
  accountant: new Set(["customers:write", "invoices:write", "expenses:submit", "reports:view"]),
};

export function can(role, permission) {
  return PERMISSIONS[role]?.has(permission) ?? false;
}
