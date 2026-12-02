import { expect, test } from "@playwright/test";
import { registerCompany, signInWithPassword, signOut, uniqueEmail } from "./helpers";

test("an accountant's expense is approved by an admin and then counts in the report", async ({ page }) => {
  const adminEmail = uniqueEmail("boss");
  const accountantEmail = uniqueEmail("acc");
  await registerCompany(page, { company: "Expense Co", name: "Boss Admin", email: adminEmail });

  // The admin adds an accountant on the Team page.
  await page.goto("/team");
  await page.getByLabel("Name").fill("Asha Accountant");
  await page.getByLabel("Email").fill(accountantEmail);
  await page.getByLabel("Temporary password").fill("temp-password-1");
  await page.getByLabel("Role", { exact: true }).selectOption("accountant");
  await page.getByRole("button", { name: "Add member" }).click();
  await expect(page.getByRole("status")).toContainText("Asha Accountant was added");
  await signOut(page);

  // The accountant submits an expense and can't approve it.
  await signInWithPassword(page, accountantEmail, "temp-password-1");
  await page.goto("/expenses/new");
  await page.getByLabel("Description").fill("Client lunch");
  await page.getByLabel("Amount").fill("2499.00");
  await page.getByLabel("Category").selectOption("meals");
  await page.getByLabel("Vendor").fill("Taj Cafe");
  await page.getByRole("button", { name: "Submit expense" }).click();
  await expect(page).toHaveURL(/\/expenses$/);
  const row = page.getByRole("row", { name: /Client lunch/ });
  await expect(row.getByText("Pending")).toBeVisible();
  await expect(page.getByRole("button", { name: /Approve/ })).toHaveCount(0);
  await signOut(page);

  // The admin sees it waiting, rejects it with a reason first.
  await signInWithPassword(page, adminEmail, "password-123");
  await expect(page.getByText("1 expense waiting for your approval")).toBeVisible();
  await page.getByRole("link", { name: "Review" }).click();
  await page.getByRole("button", { name: 'Reject "Client lunch"' }).click();
  await expect(page.getByText("Add a short note so the submitter knows why it was rejected.")).toBeVisible();
  await page.getByLabel("Note for Client lunch").fill("Please add the bill number");
  await page.getByRole("button", { name: 'Reject "Client lunch"' }).click();
  // It leaves the pending list and shows up under Rejected.
  await expect(page.getByRole("row", { name: /Client lunch/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Rejected/ })).toContainText("1");
  await signOut(page);

  // The accountant sees the reason, fixes it and resubmits.
  await signInWithPassword(page, accountantEmail, "temp-password-1");
  await page.goto("/expenses");
  await expect(page.getByText("Note: Please add the bill number")).toBeVisible();
  await page.getByRole("link", { name: "Fix and resubmit" }).click();
  await page.waitForLoadState("networkidle"); // let the form hydrate before typing into it
  await page.getByLabel("Description").fill("Client lunch (bill 1182)");
  await page.getByRole("button", { name: "Resubmit for approval" }).click();
  await expect(page.getByRole("row", { name: /bill 1182/ }).getByText("Pending")).toBeVisible();
  await signOut(page);

  // The admin approves it this time.
  await signInWithPassword(page, adminEmail, "password-123");
  await page.goto("/expenses?status=pending");
  await page.getByRole("button", { name: 'Approve "Client lunch (bill 1182)"' }).click();
  await expect(page.getByRole("row", { name: /bill 1182/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Approved/ })).toContainText("1");

  // Approved expenses show in the dashboard's totals and category breakdown.
  await page.goto("/dashboard");
  await expect(page.getByText("waiting for your approval")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Expenses by category" })).toBeVisible();
  await expect(page.locator("li", { hasText: "Meals" })).toContainText("₹2,499.00");
});

test("an admin's own expense is approved straight away", async ({ page }) => {
  await registerCompany(page, { company: "Solo Co", name: "Solo Admin", email: uniqueEmail("solo") });
  await page.goto("/expenses/new");
  await page.getByLabel("Description").fill("Domain renewal");
  await page.getByLabel("Amount").fill("1200");
  await page.getByLabel("Category").selectOption("software");
  await page.getByRole("button", { name: "Submit expense" }).click();
  await expect(page.getByRole("row", { name: /Domain renewal/ }).getByText("Approved", { exact: true })).toBeVisible();
});

test("validates the expense form", async ({ page }) => {
  await registerCompany(page, { company: "Validate Co", name: "Val Admin", email: uniqueEmail("v2") });
  await page.goto("/expenses/new");
  await page.getByRole("button", { name: "Submit expense" }).click();
  await expect(page.getByText("Description is required.")).toBeVisible();
  await expect(page.getByText("Enter an amount greater than zero, for example 2499.00.")).toBeVisible();
  await expect(page.getByText("Choose a category.")).toBeVisible();
});
