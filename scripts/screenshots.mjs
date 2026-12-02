// Takes the README screenshots from a running, seeded instance with DEMO_MODE=true.
// Usage: BASE_URL=http://localhost:3000 node scripts/screenshots.mjs
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const base = process.env.BASE_URL ?? "http://localhost:3000";
const out = "docs/screenshots";
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await context.newPage();

async function signIn(label) {
  await page.goto(`${base}/login`);
  await page.getByRole("button", { name: label }).click();
  await page.waitForURL("**/dashboard");
}

await page.goto(`${base}/login`);
await page.screenshot({ path: `${out}/login.png` });

await signIn(/^Admin at Brightworks Studio/);
await page.screenshot({ path: `${out}/dashboard.png`, fullPage: true });

await page.goto(`${base}/invoices`);
await page.screenshot({ path: `${out}/invoices.png` });

await page.goto(`${base}/invoices?status=sent`);
await page.getByRole("link", { name: /^BW-/ }).first().click();
await page.waitForLoadState("networkidle");
await page.screenshot({ path: `${out}/invoice-detail.png`, fullPage: true });

await page.goto(`${base}/invoices/new`);
await page.getByLabel("Customer").selectOption({ index: 1 });
await page.getByLabel("Description, line 1").fill("Website redesign");
await page.getByLabel("Quantity, line 1").fill("2");
await page.getByLabel("Unit price, line 1").fill("45000");
await page.getByLabel("Tax rate percent, line 1").fill("18");
await page.screenshot({ path: `${out}/new-invoice.png`, fullPage: true });

await page.goto(`${base}/expenses?status=pending`);
await page.screenshot({ path: `${out}/expenses.png` });

await context.clearCookies();
await signIn(/^Accountant at Brightworks Studio/);
await page.goto(`${base}/expenses`);
await page.screenshot({ path: `${out}/expenses-accountant.png` });

const mobile = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2 });
const m = await mobile.newPage();
await m.goto(`${base}/login`);
await m.getByRole("button", { name: /^Admin at Brightworks Studio/ }).click();
await m.waitForURL("**/dashboard");
await m.screenshot({ path: `${out}/mobile-dashboard.png` });

await browser.close();
