import { expect } from "@playwright/test";

export const DEMO_PASSWORD = "demo-password-123";

export async function signInWithDemo(page, label) {
  await page.goto("/login");
  await page.getByRole("button", { name: label }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

export async function signOut(page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
}

export async function signInWithPassword(page, email, password) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

/** Registers a brand-new company and leaves the browser signed in as its admin. */
export async function registerCompany(page, { company, name, email, password = "password-123" }) {
  await page.goto("/register");
  await page.getByLabel("Company name").fill(company);
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

export const uniqueEmail = (prefix) => `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@e2e.example`;

export async function addCustomer(page, name) {
  await page.goto("/customers/new");
  await page.getByLabel("Customer name").fill(name);
  await page.getByRole("button", { name: "Add customer" }).click();
  await expect(page).toHaveURL(/\/customers$/);
}

/** Error messages shown by the app. Next.js adds its own empty role="alert" route announcer, so skip that one. */
export const alertMessage = (page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');
