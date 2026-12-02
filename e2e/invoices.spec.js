import { expect, test } from "@playwright/test";
import { addCustomer, registerCompany, uniqueEmail } from "./helpers";

test("creates, sends and collects an invoice, with a downloadable PDF", async ({ page }) => {
  await registerCompany(page, { company: "Invoice Test Co", name: "Ira Admin", email: uniqueEmail("ira") });
  await expect(page.getByTestId("current-company")).toHaveText("Admin at Invoice Test Co");

  // Empty state asks for a customer first.
  await page.goto("/invoices/new");
  await expect(page.getByText("Add a customer first")).toBeVisible();
  await addCustomer(page, "Kapoor & Sons");

  // Build the invoice and watch the total update.
  await page.goto("/invoices/new");
  await page.getByLabel("Customer").selectOption({ label: "Kapoor & Sons" });
  await page.getByLabel("Description, line 1").fill("Website redesign");
  await page.getByLabel("Quantity, line 1").fill("2");
  await page.getByLabel("Unit price, line 1").fill("1500.50");
  await page.getByLabel("Tax rate percent, line 1").fill("18");
  await page.getByRole("button", { name: "Add line" }).click();
  await page.getByLabel("Description, line 2").fill("Hosting");
  await page.getByLabel("Unit price, line 2").fill("999");
  await page.getByLabel("Tax rate percent, line 2").fill("0");
  await expect(page.getByTestId("form-total")).toHaveText("₹4,540.18"); // 3001.00 + 540.18 + 999.00
  await page.getByLabel("Notes").fill("Pay within 15 days.");
  await page.getByRole("button", { name: "Create draft" }).click();

  // The draft has no number yet.
  await expect(page.getByRole("heading", { name: "Draft invoice" })).toBeVisible();
  await expect(page.getByTestId("invoice-total")).toHaveText("₹4,540.18");
  await expect(page.getByText("Pay within 15 days.")).toBeVisible();

  // Editing a draft works and keeps the lines.
  await page.getByRole("link", { name: "Edit" }).click();
  await expect(page.getByLabel("Description, line 2")).toHaveValue("Hosting");
  await page.getByLabel("Unit price, line 2").fill("1000");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByTestId("invoice-total")).toHaveText("₹4,541.18");

  // Sending assigns the number and freezes the invoice.
  await page.getByRole("button", { name: "Mark as sent" }).click();
  await expect(page.getByRole("heading", { name: "INV-0001" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mark as paid" })).toBeVisible();

  // The PDF downloads and is a real PDF.
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download PDF" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("INV-0001.pdf");
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  expect(bytes.length).toBeGreaterThan(1500);

  await page.getByRole("button", { name: "Mark as paid" }).click();
  await expect(page.locator("main").getByText("Paid", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark as paid" })).toHaveCount(0);

  // It shows up in the list and the dashboard counts it as collected.
  await page.goto("/invoices?status=paid");
  await expect(page.getByRole("link", { name: "INV-0001" })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByText("1 invoice issued")).toBeVisible();
});

test("validates the invoice form and explains what is wrong", async ({ page }) => {
  await registerCompany(page, { company: "Validation Co", name: "Val Admin", email: uniqueEmail("val") });
  await addCustomer(page, "Some customer");
  await page.goto("/invoices/new");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByText("Choose a customer.")).toBeVisible();

  await page.getByLabel("Customer").selectOption({ label: "Some customer" });
  await page.getByLabel("Description, line 1").fill("Thing");
  await page.getByLabel("Unit price, line 1").fill("12.345");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByText("Line 1: Enter the price as a number, for example 1200.50.")).toBeVisible();

  await page.getByLabel("Unit price, line 1").fill("12");
  await page.getByLabel("Due date").fill("2000-01-01");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByText("Due date can't be before the issue date.")).toBeVisible();
});

test("an admin can void a sent invoice after confirming", async ({ page }) => {
  await registerCompany(page, { company: "Void Co", name: "Vera Admin", email: uniqueEmail("vera") });
  await addCustomer(page, "Customer");
  await page.goto("/invoices/new");
  await page.getByLabel("Customer").selectOption({ label: "Customer" });
  await page.getByLabel("Description, line 1").fill("Service");
  await page.getByLabel("Unit price, line 1").fill("500");
  await page.getByRole("button", { name: "Create draft" }).click();
  await page.getByRole("button", { name: "Mark as sent" }).click();
  await expect(page.getByRole("heading", { name: "INV-0001" })).toBeVisible();

  await page.getByRole("button", { name: "Void", exact: true }).click();
  await page.getByRole("button", { name: "Void invoice" }).click();
  await expect(page.getByRole("button", { name: "Mark as paid" })).toHaveCount(0);
  await page.goto("/invoices?status=void");
  await expect(page.getByRole("link", { name: "INV-0001" })).toBeVisible();
});

test("a draft can be deleted after confirming", async ({ page }) => {
  await registerCompany(page, { company: "Delete Co", name: "Dan Admin", email: uniqueEmail("dan") });
  await addCustomer(page, "Customer");
  await page.goto("/invoices/new");
  await page.getByLabel("Customer").selectOption({ label: "Customer" });
  await page.getByLabel("Description, line 1").fill("Service");
  await page.getByLabel("Unit price, line 1").fill("500");
  await page.getByRole("button", { name: "Create draft" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Delete draft" }).click();
  await expect(page).toHaveURL(/\/invoices$/);
  await expect(page.getByText("No invoices yet")).toBeVisible();
});
