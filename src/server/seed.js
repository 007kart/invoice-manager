import { sql } from "drizzle-orm";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/demo";
import { addDays, addMonths, monthOf, todayISO } from "@/lib/dates";
import { calculateTotals } from "@/lib/money";
import { db } from "./db";
import { activityLog, customers, expenses, invoiceItems, invoices, organizations, users } from "./db/schema";
import { formatInvoiceNumber } from "./services/invoices";
import { hashPassword } from "./services/users";

/** Small deterministic random generator, so the demo data is the same on every run. */
function rng(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (random, list) => list[Math.floor(random() * list.length)];
const atNoon = (iso) => new Date(`${iso}T12:00:00Z`);

const CUSTOMERS = [
  ["Kapoor & Sons Hardware", "accounts@kapoorsons.example", "12 MG Road, Pune 411001", "27AABCK1234F1Z5"],
  ["Lotus Wellness Studio", "hello@lotuswellness.example", "4 Residency Road, Bengaluru 560025", "29AAECL5678M1ZP"],
  ["Greenleaf Organics", "finance@greenleaf.example", "88 Linking Road, Mumbai 400050", "27AAFCG9012B1Z2"],
  ["Orbit Logistics", "billing@orbitlogistics.example", "Plot 7, GIDC Estate, Ahmedabad 382445", "24AAGCO3456K1Z8"],
  ["Sunrise Academy", "admin@sunriseacademy.example", "21 Park Street, Kolkata 700016", null],
  ["Tandoor Tales Restaurants", "owner@tandoortales.example", "3 Connaught Place, New Delhi 110001", "07AAHCT7890N1ZQ"],
];

const SERVICES = [
  ["Website redesign (fixed scope)", 8_500_000],
  ["Monthly website maintenance", 1_200_000],
  ["Brand identity package", 4_500_000],
  ["SEO audit and report", 1_800_000],
  ["Social media creatives (per set)", 650_000],
  ["Landing page build", 2_400_000],
  ["On-site workshop (per day)", 1_500_000],
  ["Hosting and domain (annual)", 950_000],
];

const EXPENSE_TEMPLATES = [
  ["Figma team subscription", "Figma", "software", 450_000],
  ["Co-working desk rent", "Indiqube", "office", 1_800_000],
  ["Client visit, Pune (train and cab)", "IRCTC", "travel", 320_000],
  ["Google Workspace", "Google", "software", 280_000],
  ["Team lunch after launch", "Barbeque Nation", "meals", 410_000],
  ["Broadband and electricity", "ACT Fibernet", "utilities", 360_000],
  ["Instagram ad campaign", "Meta", "marketing", 900_000],
  ["Printer cartridges and stationery", "Staples", "office", 120_000],
  ["Domain renewals", "GoDaddy", "software", 190_000],
  ["Flight to Mumbai for pitch", "IndiGo", "travel", 780_000],
];

/**
 * Wipes the database and loads two demo companies so the multi-tenant behaviour is easy to see:
 * Brightworks Studio (INR, about eight months of history) and Northwind Traders (USD, a little data).
 */
export async function seedDemo(now = new Date()) {
  await db.execute(sql`truncate table ${organizations} restart identity cascade`);
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const today = todayISO(now);
  const thisMonth = monthOf(today);
  const random = rng(20260);

  // ---- Brightworks Studio
  const [org] = await db
    .insert(organizations)
    .values({
      name: "Brightworks Studio",
      address: "5th Floor, Orchid Tower\nS.G. Highway, Ahmedabad 380054",
      taxId: "24AAACB1234C1Z9",
      currency: "INR",
      invoicePrefix: "BW",
    })
    .returning();
  const [priya, rahul] = await db
    .insert(users)
    .values([
      { orgId: org.id, name: DEMO_ACCOUNTS.admin.name, email: DEMO_ACCOUNTS.admin.email, passwordHash, role: "admin" },
      { orgId: org.id, name: DEMO_ACCOUNTS.accountant.name, email: DEMO_ACCOUNTS.accountant.email, passwordHash, role: "accountant" },
    ])
    .returning();
  const customerRows = await db
    .insert(customers)
    .values(CUSTOMERS.map(([name, email, address, taxId]) => ({ orgId: org.id, name, email, address, taxId })))
    .returning();

  const drafts = [];
  const billed = [];
  for (let back = 7; back >= 0; back--) {
    const month = addMonths(thisMonth, -back);
    const count = 3 + Math.floor(random() * 3);
    for (let i = 0; i < count; i++) {
      const dayOfToday = Number(today.slice(8));
      const day = back === 0 ? 1 + Math.floor(random() * dayOfToday) : 2 + Math.floor(random() * 24);
      const issueDate = `${month}-${String(Math.min(day, 28)).padStart(2, "0")}`;
      if (issueDate > today) continue;
      const lineCount = 1 + Math.floor(random() * 3);
      const items = Array.from({ length: lineCount }, () => {
        const [description, price] = pick(random, SERVICES);
        return { description, quantity: 1 + Math.floor(random() * 2), unitPriceMinor: price, taxRateBps: 1800 };
      });
      const terms = random() < 0.5 ? 15 : 30;
      const dueDate = addDays(issueDate, terms);
      const customer = pick(random, customerRows);
      let status = "paid";
      if (dueDate >= today) status = "sent";
      else if (random() < 0.07) status = "sent"; // overdue
      billed.push({ customer, issueDate, dueDate, items, status, paidDays: 3 + Math.floor(random() * terms) });
    }
  }
  // One void invoice and two drafts to show every status.
  billed[2].status = "void";
  drafts.push(
    { customer: customerRows[0], issueDate: today, dueDate: addDays(today, 15), items: [{ description: "Landing page build", quantity: 1, unitPriceMinor: 2_400_000, taxRateBps: 1800 }] },
    { customer: customerRows[4], issueDate: today, dueDate: addDays(today, 30), items: [{ description: "Brand identity package", quantity: 1, unitPriceMinor: 4_500_000, taxRateBps: 1800 }] },
  );

  billed.sort((a, b) => a.issueDate.localeCompare(b.issueDate));
  let sequence = 1;
  for (const inv of billed) {
    const totals = calculateTotals(inv.items);
    const sentAt = atNoon(inv.issueDate);
    const paidAt = inv.status === "paid" ? atNoon(addDays(inv.issueDate, inv.paidDays)) : null;
    const [row] = await db
      .insert(invoices)
      .values({
        orgId: org.id,
        customerId: inv.customer.id,
        number: formatInvoiceNumber("BW", sequence++),
        status: inv.status,
        issueDate: inv.issueDate,
        dueDate: inv.dueDate,
        notes: "Payment by bank transfer within the due date. Thank you for your business.",
        currency: "INR",
        subtotalMinor: totals.subtotalMinor,
        taxMinor: totals.taxMinor,
        totalMinor: totals.totalMinor,
        createdBy: random() < 0.7 ? rahul.id : priya.id,
        createdAt: sentAt,
        sentAt,
        paidAt: paidAt && paidAt <= now ? paidAt : null,
        voidedAt: inv.status === "void" ? atNoon(addDays(inv.issueDate, 2)) : null,
      })
      .returning({ id: invoices.id });
    await db.insert(invoiceItems).values(
      inv.items.map((item, position) => ({ orgId: org.id, invoiceId: row.id, position, ...item })),
    );
  }
  for (const inv of drafts) {
    const totals = calculateTotals(inv.items);
    const [row] = await db
      .insert(invoices)
      .values({
        orgId: org.id,
        customerId: inv.customer.id,
        status: "draft",
        issueDate: inv.issueDate,
        dueDate: inv.dueDate,
        currency: "INR",
        subtotalMinor: totals.subtotalMinor,
        taxMinor: totals.taxMinor,
        totalMinor: totals.totalMinor,
        createdBy: rahul.id,
      })
      .returning({ id: invoices.id });
    await db.insert(invoiceItems).values(inv.items.map((item, position) => ({ orgId: org.id, invoiceId: row.id, position, ...item })));
  }
  await db.update(organizations).set({ nextInvoiceNumber: sequence }).where(sql`${organizations.id} = ${org.id}`);

  // Expenses: older months are approved; this month has some waiting for review and one rejected.
  const expenseRows = [];
  for (let back = 7; back >= 0; back--) {
    const month = addMonths(thisMonth, -back);
    const count = back === 0 ? 6 : 4 + Math.floor(random() * 3);
    for (let i = 0; i < count; i++) {
      const [description, vendor, category, amountMinor] = pick(random, EXPENSE_TEMPLATES);
      const day = back === 0 ? 1 + Math.floor(random() * Number(today.slice(8))) : 1 + Math.floor(random() * 26);
      const expenseDate = `${month}-${String(day).padStart(2, "0")}`;
      if (expenseDate > today) continue;
      const byAdmin = random() < 0.25;
      let status = "approved";
      let reviewNote = null;
      if (back === 0 && i % 3 === 0) status = "pending";
      if (back === 0 && i === 1) {
        status = "rejected";
        reviewNote = "Please attach the invoice or receipt number and resubmit.";
      }
      const jitter = Math.round((amountMinor * 6 * (0.9 + random() * 0.25)) / 100) * 100;
      expenseRows.push({
        orgId: org.id,
        submittedBy: byAdmin ? priya.id : rahul.id,
        description,
        vendor,
        category,
        amountMinor: jitter,
        expenseDate,
        status: byAdmin ? "approved" : status,
        reviewedBy: byAdmin || status !== "pending" ? priya.id : null,
        reviewedAt: byAdmin || status !== "pending" ? atNoon(expenseDate) : null,
        reviewNote: byAdmin ? "Auto-approved (entered by an admin)" : reviewNote,
        createdAt: atNoon(expenseDate),
      });
    }
  }
  if (expenseRows.length > 0) await db.insert(expenses).values(expenseRows);

  // An activity feed that matches the data: the 25 most recent events.
  const events = [{ action: "company.created", entityType: "organization", entityId: org.id, detail: { name: org.name }, actorId: priya.id, createdAt: atNoon(addDays(today, -230)) }];
  const invoiceRows = await db.select().from(invoices).where(sql`${invoices.orgId} = ${org.id}`);
  for (const inv of invoiceRows) {
    if (inv.sentAt) events.push({ action: "invoice.sent", entityType: "invoice", entityId: inv.id, detail: { number: inv.number }, actorId: inv.createdBy, createdAt: inv.sentAt });
    if (inv.paidAt) events.push({ action: "invoice.paid", entityType: "invoice", entityId: inv.id, detail: { number: inv.number }, actorId: priya.id, createdAt: inv.paidAt });
  }
  for (const e of expenseRows) {
    events.push({ action: "expense.submitted", entityType: "expense", entityId: null, detail: { description: e.description, autoApproved: e.submittedBy === priya.id }, actorId: e.submittedBy, createdAt: e.createdAt });
    if (e.reviewedAt && e.submittedBy !== priya.id) {
      events.push({ action: `expense.${e.status}`, entityType: "expense", entityId: null, detail: { description: e.description }, actorId: priya.id, createdAt: new Date(e.reviewedAt.getTime() + 3_600_000) });
    }
  }
  events.sort((a, b) => b.createdAt - a.createdAt);
  await db.insert(activityLog).values(events.slice(0, 25).map((e) => ({ orgId: org.id, ...e })));

  // ---- Northwind Traders: a second company, so the demo can show that tenants are isolated.
  const [other] = await db.insert(organizations).values({ name: "Northwind Traders", currency: "USD", invoicePrefix: "NW", nextInvoiceNumber: 2 }).returning();
  const [sam] = await db
    .insert(users)
    .values({ orgId: other.id, name: DEMO_ACCOUNTS.other.name, email: DEMO_ACCOUNTS.other.email, passwordHash, role: "admin" })
    .returning();
  const [acme] = await db.insert(customers).values({ orgId: other.id, name: "Acme Imports Ltd", email: "ap@acme.example" }).returning();
  const nwTotals = calculateTotals([{ quantity: 10, unitPriceMinor: 12_500, taxRateBps: 0 }]);
  const [nwInvoice] = await db
    .insert(invoices)
    .values({
      orgId: other.id,
      customerId: acme.id,
      number: "NW-0001",
      status: "sent",
      issueDate: addDays(today, -5),
      dueDate: addDays(today, 25),
      currency: "USD",
      subtotalMinor: nwTotals.subtotalMinor,
      taxMinor: nwTotals.taxMinor,
      totalMinor: nwTotals.totalMinor,
      createdBy: sam.id,
      sentAt: atNoon(addDays(today, -5)),
    })
    .returning({ id: invoices.id });
  await db.insert(invoiceItems).values({ orgId: other.id, invoiceId: nwInvoice.id, position: 0, description: "Wholesale order #4471", quantity: 10, unitPriceMinor: 12_500, taxRateBps: 0 });

  return { orgId: org.id, otherOrgId: other.id, otherInvoiceId: nwInvoice.id };
}
