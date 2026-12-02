import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { renderInvoicePdf, toLatin1, wrapText } from "@/lib/invoice-pdf";

const baseInvoice = (items, overrides = {}) => ({
  number: "BW-0042",
  status: "sent",
  issueDate: "2026-03-01",
  dueDate: "2026-03-16",
  currency: "INR",
  notes: "Pay by bank transfer.",
  org: { name: "Brightworks Studio", address: "5th Floor, Orchid Tower\nAhmedabad 380054", taxId: "24AAACB1234C1Z9" },
  customer: { name: "Kapoor & Sons", email: "accounts@kapoor.example", address: "12 MG Road, Pune", taxId: null },
  items: items.map((i, n) => ({ id: String(n), ...i })),
  ...overrides,
});
const item = (description, quantity = 1, unitPriceMinor = 100_000, taxRateBps = 1800) => ({ description, quantity, unitPriceMinor, taxRateBps });

describe("toLatin1", () => {
  it("keeps plain text and swaps characters the built-in font can't draw", () => {
    expect(toLatin1("Café – “quoted” ₹500")).toBe("Café - \"quoted\" Rs.500");
    expect(toLatin1("日本語")).toBe("???");
    expect(toLatin1(null)).toBe("");
  });
});

describe("wrapText", () => {
  it("wraps at word boundaries within the width", async () => {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const lines = wrapText("The quick brown fox jumps over the lazy dog again and again", font, 10, 120);
    expect(lines.length).toBeGreaterThan(2);
    for (const l of lines) expect(font.widthOfTextAtSize(l, 10)).toBeLessThanOrEqual(120);
    expect(lines.join(" ")).toBe("The quick brown fox jumps over the lazy dog again and again");
  });

  it("breaks a word that is too long for a line, and keeps explicit newlines", async () => {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const lines = wrapText("a".repeat(200), font, 10, 100);
    for (const l of lines) expect(font.widthOfTextAtSize(l, 10)).toBeLessThanOrEqual(100);
    expect(lines.join("")).toBe("a".repeat(200));
    expect(wrapText("one\ntwo", font, 10, 100)).toEqual(["one", "two"]);
  });
});

describe("renderInvoicePdf", () => {
  it("produces a valid one-page PDF with the invoice's title and author", async () => {
    const bytes = await renderInvoicePdf(baseInvoice([item("Website redesign")]));
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toBe("Invoice BW-0042");
    expect(doc.getAuthor()).toBe("Brightworks Studio");
  });

  it("labels a draft", async () => {
    const doc = await PDFDocument.load(await renderInvoicePdf(baseInvoice([item("x")], { number: null, status: "draft" })));
    expect(doc.getTitle()).toBe("Invoice (draft)");
  });

  it("continues on more pages when there are many lines", async () => {
    const items = Array.from({ length: 60 }, (_, i) => item(`Line item number ${i + 1} with a reasonably long description to wrap`, 2, 12_345));
    const doc = await PDFDocument.load(await renderInvoicePdf(baseInvoice(items)));
    expect(doc.getPageCount()).toBeGreaterThan(1);
  });

  it("copes with long text, many notes and characters outside Latin-1", async () => {
    const invoice = baseInvoice([item("Ünïcode — “fancy” ₹ 日本語 " + "very long ".repeat(60))], { notes: "Note line.\n".repeat(80) });
    const doc = await PDFDocument.load(await renderInvoicePdf(invoice));
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
  });

  it("works for a company with no address or tax ID", async () => {
    const invoice = baseInvoice([item("x")], { org: { name: "Solo", address: null, taxId: null }, notes: null });
    await expect(renderInvoicePdf(invoice)).resolves.toBeInstanceOf(Uint8Array);
  });
});
