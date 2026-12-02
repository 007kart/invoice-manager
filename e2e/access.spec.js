import { expect, test } from "@playwright/test";
import { alertMessage, signInWithDemo, signInWithPassword, signOut } from "./helpers";

test("signed-out visitors are sent to the login page and returned afterwards", async ({ page }) => {
  await page.goto("/invoices");
  await expect(page).toHaveURL(/\/login\?next=%2Finvoices/);
  await page.getByLabel("Email").fill("priya@brightworks.example");
  await page.getByLabel("Password").fill("demo-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/invoices$/);
  await expect(page.getByRole("heading", { name: "Invoices" })).toBeVisible();
});

test("shows a clear error for a wrong password, and locks the account after repeated failures", async ({ page }) => {
  await page.goto("/login");
  // A fresh address each run: failed attempts are remembered per email in the database.
  const email = `ghost-${Date.now()}@nowhere.example`;
  for (let i = 0; i < 5; i++) {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(alertMessage(page)).toHaveText("Email or password is incorrect.");
    // The form clears the password after a failed attempt; wait for that before typing again.
    await expect(page.getByLabel("Password")).toHaveValue("");
  }
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(alertMessage(page)).toContainText("Too many failed attempts");
});

test("an accountant has no admin pages or controls", async ({ page }) => {
  await signInWithDemo(page, /Accountant at Brightworks/);
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Invoices" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Team" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Settings" })).toHaveCount(0);

  for (const path of ["/team", "/settings"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByText("Page not found")).toBeVisible();
  }

  // Sent invoices can't be voided by an accountant.
  await page.goto("/invoices?status=sent");
  await page.getByRole("link", { name: /^BW-/ }).first().click();
  await expect(page.getByRole("button", { name: "Mark as paid" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Void", exact: true })).toHaveCount(0);

  // Expenses submitted by others show no approve buttons.
  await page.goto("/expenses?status=pending");
  await expect(page.getByRole("button", { name: /^Approve/ })).toHaveCount(0);
});

test("an admin can't see another company's invoices, PDFs or customers", async ({ page }) => {
  // Find one of Brightworks' invoices.
  await signInWithDemo(page, /^Admin at Brightworks Studio/);
  await page.goto("/invoices?status=paid");
  const link = page.getByRole("link", { name: /^BW-/ }).first();
  const invoicePath = await link.getAttribute("href");
  const invoiceId = invoicePath.split("/").pop();
  await page.goto("/customers");
  const customerPath = await page.getByRole("link", { name: "Kapoor & Sons Hardware" }).getAttribute("href");
  await signOut(page);

  // Another company's admin gets "not found" for all of them.
  await signInWithDemo(page, /Northwind Traders/);
  await expect(page.getByTestId("current-company")).toHaveText("Admin at Northwind Traders");
  const invoicePage = await page.goto(invoicePath);
  expect(invoicePage?.status()).toBe(404);
  const customerPage = await page.goto(customerPath);
  expect(customerPage?.status()).toBe(404);
  const pdf = await page.request.get(`/api/invoices/${invoiceId}/pdf`);
  expect(pdf.status()).toBe(404);

  // Their own list only contains their own invoice.
  await page.goto("/invoices");
  await expect(page.getByRole("link", { name: /^NW-/ })).toHaveCount(1);
  await expect(page.getByRole("link", { name: /^BW-/ })).toHaveCount(0);
  const own = await page.request.get(`/api/invoices/${invoiceId}/pdf`);
  expect(own.status()).toBe(404);
});

test("the PDF endpoint needs a session and a valid id", async ({ page, request }) => {
  const anonymous = await request.get("/api/invoices/00000000-0000-4000-8000-000000000000/pdf");
  expect(anonymous.status()).toBe(401);

  await signInWithPassword(page, "priya@brightworks.example", "demo-password-123");
  const bad = await page.request.get("/api/invoices/not-a-uuid/pdf");
  expect(bad.status()).toBe(404);
  const missing = await page.request.get("/api/invoices/00000000-0000-4000-8000-000000000000/pdf");
  expect(missing.status()).toBe(404);
});
