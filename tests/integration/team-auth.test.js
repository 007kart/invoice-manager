import { beforeEach, describe, expect, it } from "vitest";
import { createTeamMember, changeRole, clearFailedLogins, findUserByEmail, getUserById, listTeam, loginLockoutMs, recordFailedLogin, registerCompany, removeMember, verifyCredentials } from "@/server/services/users";
import { updateSettings } from "@/server/services/organization";
import { createCustomer, listCustomers, updateCustomer } from "@/server/services/customers";
import { createInvoice, markInvoicePaid, sendInvoice, voidInvoice } from "@/server/services/invoices";
import { reviewExpense, submitExpense } from "@/server/services/expenses";
import { monthlyReport } from "@/server/services/reports";
import { customerInput, expenseInput, invoiceInput, makeCompany, makeDraft, resetDb } from "../support/db";

describe("registration and sign-in", () => {
  beforeEach(resetDb);

  it("creates a company with its first admin, and the password is hashed", async () => {
    const user = await registerCompany({ companyName: "Acme", name: "Ana", email: "Ana@Acme.example", password: "password-123" });
    expect(user).toMatchObject({ role: "admin", email: "ana@acme.example" });
    expect((await getUserById(user.id)).orgName).toBe("Acme");
    expect(await verifyCredentials("ANA@acme.example", "password-123")).toMatchObject({ id: user.id });
  });

  it("rejects wrong passwords and unknown emails the same way", async () => {
    await registerCompany({ companyName: "Acme", name: "Ana", email: "ana@acme.example", password: "password-123" });
    expect(await verifyCredentials("ana@acme.example", "wrong-password")).toBeNull();
    expect(await verifyCredentials("nobody@acme.example", "password-123")).toBeNull();
  });

  it("doesn't allow the same email twice, even across companies", async () => {
    await registerCompany({ companyName: "Acme", name: "Ana", email: "ana@acme.example", password: "password-123" });
    await expect(registerCompany({ companyName: "Other", name: "Ana 2", email: "ANA@acme.example", password: "password-123" })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await findUserByEmail("ana@acme.example")).toBeTruthy();
  });

  it("locks sign-in after repeated failures and unlocks when the window passes", async () => {
    const email = "locked@acme.example";
    const start = new Date("2026-03-10T12:00:00Z");
    expect(await loginLockoutMs(email, start)).toBe(0);
    for (let i = 0; i < 5; i++) await recordFailedLogin(email, new Date(start.getTime() - i * 60_000));
    expect(await loginLockoutMs(email, start)).toBeGreaterThan(0);
    expect(await loginLockoutMs(email, new Date(start.getTime() + 16 * 60_000))).toBe(0);
    await clearFailedLogins(email);
    expect(await loginLockoutMs(email, start)).toBe(0);
  });
});

describe("team management", () => {
  let co;
  beforeEach(async () => {
    await resetDb();
    co = await makeCompany();
  });

  it("only admins can see or change the team", async () => {
    await expect(listTeam(co.accountantCtx)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(createTeamMember(co.accountantCtx, { name: "X", email: "x@x.io", password: "password-123", role: "admin" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(changeRole(co.accountantCtx, co.admin.id, "accountant")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(removeMember(co.accountantCtx, co.admin.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(updateSettings(co.accountantCtx, { name: "X", address: null, taxId: null, currency: "INR", invoicePrefix: "X" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("adds members who can sign in with the password they were given", async () => {
    const member = await createTeamMember(co.adminCtx, { name: "New Person", email: "new@co.example", password: "temp-password-1", role: "accountant" });
    expect(member).toMatchObject({ orgId: co.orgId, role: "accountant" });
    expect(await verifyCredentials("new@co.example", "temp-password-1")).toMatchObject({ id: member.id });
    expect(await listTeam(co.adminCtx)).toHaveLength(3);
    await expect(createTeamMember(co.adminCtx, { name: "Dup", email: "new@co.example", password: "password-123", role: "admin" })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("never leaves a company without an admin", async () => {
    await expect(changeRole(co.adminCtx, co.admin.id, "accountant")).rejects.toMatchObject({ code: "CONFLICT" });
    await changeRole(co.adminCtx, co.accountant.id, "admin");
    await expect(changeRole({ ...co.adminCtx }, co.admin.id, "accountant")).resolves.toMatchObject({ role: "accountant" });
  });

  it("can't demote both admins at once", async () => {
    await changeRole(co.adminCtx, co.accountant.id, "admin");
    const secondCtx = { ...co.accountantCtx, role: "admin" };
    const results = await Promise.allSettled([changeRole(co.adminCtx, co.accountant.id, "accountant"), changeRole(secondCtx, co.admin.id, "accountant")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const remaining = results.find((r) => r.status === "fulfilled").value;
    const admins = (await getUserById(co.admin.id)).role === "admin" ? 1 : 0;
    const otherAdmins = (await getUserById(co.accountant.id)).role === "admin" ? 1 : 0;
    expect(admins + otherAdmins).toBe(1);
    expect(remaining.role).toBe("accountant");
  });

  it("won't remove yourself, or someone with invoices or expenses on record", async () => {
    await expect(removeMember(co.adminCtx, co.admin.id)).rejects.toMatchObject({ code: "CONFLICT" });
    await makeDraft(co.accountantCtx);
    await expect(removeMember(co.adminCtx, co.accountant.id)).rejects.toMatchObject({ message: expect.stringContaining("on record") });
  });

  it("removes a member who has no history", async () => {
    const member = await createTeamMember(co.adminCtx, { name: "Temp", email: "temp@co.example", password: "password-123", role: "accountant" });
    await removeMember(co.adminCtx, member.id);
    expect(await getUserById(member.id)).toBeNull();
  });

  it("applies a role change straight away", async () => {
    await changeRole(co.adminCtx, co.accountant.id, "admin");
    expect((await getUserById(co.accountant.id)).role).toBe("admin");
  });
});

describe("customers", () => {
  it("creates, updates and searches by name or email", async () => {
    await resetDb();
    const co = await makeCompany();
    const c = await createCustomer(co.accountantCtx, customerInput({ name: "Lotus Wellness", email: "hello@lotus.example" }));
    await createCustomer(co.accountantCtx, customerInput({ name: "Orbit" }));
    await updateCustomer(co.accountantCtx, c.id, { name: "Lotus Wellness Pvt", email: "hello@lotus.example", address: "Bengaluru", taxId: null });
    expect((await listCustomers(co.adminCtx, { search: "lotus" })).rows[0]).toMatchObject({ name: "Lotus Wellness Pvt", address: "Bengaluru" });
    expect((await listCustomers(co.adminCtx, { search: "HELLO@" })).total).toBe(1);
    expect((await listCustomers(co.adminCtx)).rows.map((r) => r.name)).toEqual(["Lotus Wellness Pvt", "Orbit"]);
  });
});

describe("monthly report", () => {
  let co;
  beforeEach(async () => {
    await resetDb();
    co = await makeCompany();
  });

  const NOW = new Date("2026-03-20T12:00:00Z");

  async function invoiceFor(issueDate, dueDate, qty = 1, price = 100_000, tax = 0) {
    const customer = (await listCustomersOnce(co)) ?? (await createCustomer(co.adminCtx, customerInput()));
    return createInvoice(co.adminCtx, invoiceInput(customer.id, { issueDate, dueDate, items: [{ description: "Work", quantity: qty, unitPriceMinor: price, taxRateBps: tax }] }));
  }
  async function listCustomersOnce(c) {
    return (await listCustomers(c.adminCtx)).rows[0];
  }

  it("totals revenue from sent and paid invoices only, by issue month", async () => {
    const sentInMarch = await invoiceFor("2026-03-05", "2026-04-05", 1, 100_000, 1800); // total 118_000
    const paidInMarch = await invoiceFor("2026-03-10", "2026-04-10", 2, 50_000); // 100_000
    const voided = await invoiceFor("2026-03-11", "2026-04-11", 1, 999_999);
    await invoiceFor("2026-03-12", "2026-04-12", 1, 777_777); // stays a draft: not revenue
    const february = await invoiceFor("2026-02-10", "2026-03-10", 1, 40_000);
    for (const inv of [sentInMarch, paidInMarch, voided, february]) await sendInvoice(co.adminCtx, inv.id, new Date(`${inv.issueDate}T12:00:00Z`));
    await markInvoicePaid(co.adminCtx, paidInMarch.id, new Date("2026-03-15T12:00:00Z"));
    await voidInvoice(co.adminCtx, voided.id);

    const march = await monthlyReport(co.adminCtx, "2026-03", NOW);
    // The voided invoice keeps its issue month but isn't counted; drafts never are.
    expect(march.revenueMinor).toBe(218_000);
    expect(march.invoiceCount).toBe(2);
    expect(march.collectedMinor).toBe(100_000);
    expect(march.outstandingMinor).toBe(118_000 + 40_000);
    expect(march.outstandingCount).toBe(2);

    const feb = await monthlyReport(co.adminCtx, "2026-02", NOW);
    expect(feb.revenueMinor).toBe(40_000);
    expect(feb.collectedMinor).toBe(0);

    const trend = Object.fromEntries(march.series.map((m) => [m.month, m.revenueMinor]));
    expect(march.series).toHaveLength(12);
    expect(march.series[0].month).toBe("2025-04");
    expect(trend["2026-03"]).toBe(218_000);
    expect(trend["2026-02"]).toBe(40_000);
    expect(trend["2026-01"]).toBe(0);
  });

  it("counts overdue invoices by due date, not issue month", async () => {
    const late = await invoiceFor("2026-02-01", "2026-03-01", 1, 25_000);
    const onTime = await invoiceFor("2026-03-01", "2026-03-20", 1, 10_000); // due today: not overdue yet
    await sendInvoice(co.adminCtx, late.id);
    await sendInvoice(co.adminCtx, onTime.id);
    const report = await monthlyReport(co.adminCtx, "2026-03", NOW);
    expect(report).toMatchObject({ overdueCount: 1, overdueMinor: 25_000, outstandingCount: 2 });
  });

  it("counts only approved expenses, grouped by category", async () => {
    const approve = async (input) => {
      const e = await submitExpense(co.accountantCtx, input);
      await reviewExpense(co.adminCtx, e.id, { decision: "approved", note: "" });
    };
    await approve(expenseInput({ category: "travel", amount: 30_000, expenseDate: "2026-03-03" }));
    await approve(expenseInput({ category: "travel", amount: 20_000, expenseDate: "2026-03-09" }));
    await approve(expenseInput({ category: "software", amount: 80_000, expenseDate: "2026-03-20" }));
    await approve(expenseInput({ category: "office", amount: 5_000, expenseDate: "2026-02-28" })); // other month
    await submitExpense(co.accountantCtx, expenseInput({ amount: 900_000, expenseDate: "2026-03-04" })); // pending
    const rejected = await submitExpense(co.accountantCtx, expenseInput({ amount: 700_000, expenseDate: "2026-03-05" }));
    await reviewExpense(co.adminCtx, rejected.id, { decision: "rejected", note: "no" });
    await submitExpense(co.adminCtx, expenseInput({ category: "meals", amount: 12_000, expenseDate: "2026-03-18" })); // auto-approved

    const report = await monthlyReport(co.adminCtx, "2026-03", NOW);
    expect(report.expensesMinor).toBe(142_000);
    expect(report.categories).toEqual([
      { category: "software", totalMinor: 80_000, count: 1 },
      { category: "travel", totalMinor: 50_000, count: 2 },
      { category: "meals", totalMinor: 12_000, count: 1 },
    ]);
    expect(report.pendingExpenseCount).toBe(1);
    expect(report.pendingExpenseMinor).toBe(900_000);
    expect(report.netMinor).toBe(-142_000);
    expect(report.series.find((m) => m.month === "2026-02").expensesMinor).toBe(5_000);
  });

  it("returns zeros for a month with no data", async () => {
    const report = await monthlyReport(co.adminCtx, "2030-01", NOW);
    expect(report).toMatchObject({ revenueMinor: 0, expensesMinor: 0, netMinor: 0, collectedMinor: 0, invoiceCount: 0, categories: [] });
    expect(report.series.every((m) => m.revenueMinor === 0 && m.expensesMinor === 0)).toBe(true);
  });

  it("is open to accountants too", async () => {
    await expect(monthlyReport(co.accountantCtx, "2026-03", NOW)).resolves.toBeTruthy();
  });
});
