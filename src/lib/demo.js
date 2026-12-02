/** Accounts created by `npm run db:seed`. Used by the one-click demo sign-in (DEMO_MODE=true). */
export const DEMO_PASSWORD = "demo-password-123";

export const DEMO_ACCOUNTS = {
  admin: { email: "priya@brightworks.example", label: "Admin at Brightworks Studio", name: "Priya Nair" },
  accountant: { email: "rahul@brightworks.example", label: "Accountant at Brightworks Studio", name: "Rahul Mehta" },
  other: { email: "sam@northwind.example", label: "Admin at Northwind Traders (another company)", name: "Sam Carter" },
};

export function isDemoMode() {
  return process.env.DEMO_MODE === "true";
}
