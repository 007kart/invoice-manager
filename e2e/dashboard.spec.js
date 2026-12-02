import { expect, test } from "@playwright/test";
import { alertMessage, signInWithDemo } from "./helpers";

test("the dashboard shows the month's figures, a 12-month chart and activity", async ({ page }) => {
  await signInWithDemo(page, /^Admin at Brightworks Studio/);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  for (const label of ["Revenue", "Expenses", "Net", "Collected"]) {
    await expect(page.locator("main").getByText(label, { exact: true }).first()).toBeVisible();
  }
  await expect(page.getByRole("img", { name: "Revenue and expenses by month" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent activity" })).toBeVisible();

  // The chart's figures are also available as a table.
  await page.getByText("Show the figures as a table").click();
  await expect(page.getByRole("table").filter({ hasText: "Net" }).getByRole("row")).toHaveCount(13);
});

test("you can move between months and can't go into the future", async ({ page }) => {
  await signInWithDemo(page, /^Admin at Brightworks Studio/);
  const nav = page.getByRole("navigation", { name: "Choose month" });
  await expect(nav.getByRole("link", { name: /→/ })).toHaveCount(0); // already on the current month
  await nav.getByRole("link", { name: /←/ }).click();
  await expect(page).toHaveURL(/month=\d{4}-\d{2}/);
  await expect(nav.getByRole("link", { name: /→/ })).toBeVisible();
  const future = await page.goto("/dashboard?month=2999-01");
  expect(future?.status()).toBe(200);
  await expect(nav.getByRole("link", { name: /→/ })).toHaveCount(0); // clamped back to the current month
});

test("lists can be filtered and searched", async ({ page }) => {
  await signInWithDemo(page, /^Admin at Brightworks Studio/);
  await page.goto("/invoices");
  await page.locator('a[href="/invoices?status=draft"]').click();
  await expect(page.getByRole("row")).toHaveCount(3); // header + 2 drafts
  await page.goto("/invoices");
  await page.getByRole("searchbox").fill("Lotus");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/q=Lotus/);
  for (const cell of await page.getByRole("row").getByText(/Lotus/).all()) await expect(cell).toBeVisible();
  await expect(page.getByRole("row", { name: /Kapoor/ })).toHaveCount(0);
});

test("an admin can change company settings and manage the team safely", async ({ page }) => {
  await signInWithDemo(page, /^Admin at Brightworks Studio/);
  await page.goto("/team");
  // The only admin can't be demoted or removed from the UI.
  await expect(page.getByLabel("Role for Priya Nair")).toBeDisabled();
  await expect(page.getByRole("row", { name: /Priya Nair/ }).getByRole("button", { name: "Remove" })).toHaveCount(0);
  // Someone with invoices on record can't be removed.
  await page.getByRole("row", { name: /Rahul Mehta/ }).getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove Rahul Mehta" }).click();
  await expect(alertMessage(page)).toContainText("on record");

  await page.goto("/settings");
  await page.getByLabel("Invoice prefix").fill("brt");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status")).toHaveText("Settings saved.");
  await page.getByLabel("Invoice prefix").fill("BW");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByRole("status")).toHaveText("Settings saved.");
  // Currency is locked once invoices exist. Reload for a clean form before trying.
  await page.goto("/settings");
  await page.getByLabel("Currency").selectOption("USD");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(alertMessage(page)).toContainText("currency can't be changed");
});
