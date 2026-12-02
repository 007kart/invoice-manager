import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { calculateTotals, formatMoneyCode, bpsToPercentText } from "./money";
import { formatDate } from "./dates";

const PAGE = { width: 595.28, height: 841.89 }; // A4 in points
const MARGIN = 48;
const COLORS = { text: rgb(0.1, 0.12, 0.16), muted: rgb(0.4, 0.44, 0.5), line: rgb(0.82, 0.84, 0.88), accent: rgb(0.11, 0.31, 0.85) };

// The built-in Helvetica only has Latin-1 glyphs, so anything else is replaced rather than crashing the export.
export function toLatin1(text) {
  return String(text ?? "")
    .replace(/[\r\t]/g, " ")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/₹/g, "Rs.")
    .replace(/[^\n\x20-\x7E\xA0-\xFF]/g, "?");
}

/** Splits text into lines that fit `maxWidth`, breaking on spaces and, for very long words, mid-word. */
export function wrapText(text, font, size, maxWidth) {
  const lines = [];
  for (const paragraph of toLatin1(text).split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      let rest = word;
      while (font.widthOfTextAtSize(rest, size) > maxWidth) {
        let cut = rest.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > maxWidth) cut--;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * Renders an invoice (as returned by getInvoice) to PDF bytes. Long item lists continue on extra pages.
 */
export async function renderInvoicePdf(invoice) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const money = (minor) => formatMoneyCode(minor, invoice.currency);
  const totals = calculateTotals(invoice.items);
  const title = invoice.number ? `Invoice ${invoice.number}` : "Invoice (draft)";
  pdf.setTitle(toLatin1(title));
  pdf.setAuthor(toLatin1(invoice.org.name));
  pdf.setProducer("Invoice Manager");

  let page;
  let y;
  const contentWidth = PAGE.width - MARGIN * 2;
  const cols = {
    description: MARGIN,
    qty: MARGIN + 250,
    price: MARGIN + 290,
    tax: MARGIN + 380,
    amount: PAGE.width - MARGIN,
  };

  const text = (value, x, size = 10, font = regular, color = COLORS.text) =>
    page.drawText(toLatin1(value), { x, y, size, font, color });
  const textRight = (value, right, size = 10, font = regular, color = COLORS.text) => {
    const t = toLatin1(value);
    page.drawText(t, { x: right - font.widthOfTextAtSize(t, size), y, size, font, color });
  };
  const rule = (at = y) =>
    page.drawLine({ start: { x: MARGIN, y: at }, end: { x: PAGE.width - MARGIN, y: at }, thickness: 0.6, color: COLORS.line });

  function newPage() {
    page = pdf.addPage([PAGE.width, PAGE.height]);
    y = PAGE.height - MARGIN;
  }

  function tableHeader() {
    text("Description", cols.description, 9, bold, COLORS.muted);
    textRight("Qty", cols.qty + 20, 9, bold, COLORS.muted);
    textRight("Unit price", cols.price + 70, 9, bold, COLORS.muted);
    textRight("Tax", cols.tax + 30, 9, bold, COLORS.muted);
    textRight("Amount", cols.amount, 9, bold, COLORS.muted);
    y -= 6;
    rule();
    y -= 16;
  }

  newPage();

  // Header: company on the left, invoice details on the right.
  text(invoice.org.name, MARGIN, 16, bold);
  textRight("INVOICE", PAGE.width - MARGIN, 20, bold, COLORS.accent);
  y -= 16;
  const orgLines = [...wrapText(invoice.org.address ?? "", regular, 9, 230), ...(invoice.org.taxId ? [`Tax ID: ${invoice.org.taxId}`] : [])].filter(Boolean);
  const meta = [
    ["Number", invoice.number ?? "Draft"],
    ["Issued", formatDate(invoice.issueDate)],
    ["Due", formatDate(invoice.dueDate)],
    ["Status", invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)],
  ];
  const headerTop = y;
  for (const line of orgLines) {
    text(line, MARGIN, 9, regular, COLORS.muted);
    y -= 13;
  }
  const afterOrg = y;
  y = headerTop;
  for (const [label, value] of meta) {
    text(label, PAGE.width - MARGIN - 150, 9, regular, COLORS.muted);
    textRight(value, PAGE.width - MARGIN, 10, bold);
    y -= 15;
  }
  y = Math.min(afterOrg, y) - 18;

  // Bill to.
  text("Bill to", MARGIN, 9, bold, COLORS.muted);
  y -= 15;
  text(invoice.customer.name, MARGIN, 11, bold);
  y -= 14;
  const customerLines = [
    ...wrapText(invoice.customer.address ?? "", regular, 9, 260),
    ...(invoice.customer.email ? [invoice.customer.email] : []),
    ...(invoice.customer.taxId ? [`Tax ID: ${invoice.customer.taxId}`] : []),
  ].filter(Boolean);
  for (const line of customerLines) {
    text(line, MARGIN, 9, regular, COLORS.muted);
    y -= 13;
  }
  y -= 14;

  // Line items.
  tableHeader();
  for (const line of totals.lines.map((l, i) => ({ ...l, description: invoice.items[i].description }))) {
    const wrapped = wrapText(line.description, regular, 10, cols.qty - cols.description - 30);
    const needed = wrapped.length * 13 + 10;
    if (y - needed < MARGIN + 150) {
      newPage();
      tableHeader();
    }
    const rowTop = y;
    textRight(String(line.quantity), cols.qty + 20);
    textRight(money(line.unitPriceMinor), cols.price + 70);
    textRight(`${bpsToPercentText(line.taxRateBps)}%`, cols.tax + 30);
    textRight(money(line.amountMinor), cols.amount);
    y = rowTop;
    for (const part of wrapped) {
      text(part, cols.description);
      y -= 13;
    }
    y -= 4;
    rule(y + 2);
    y -= 12;
  }

  // Totals (kept together on one page).
  if (y < MARGIN + 110) newPage();
  y -= 4;
  const labelX = PAGE.width - MARGIN - 190;
  for (const [label, value, strong] of [
    ["Subtotal", money(totals.subtotalMinor), false],
    ["Tax", money(totals.taxMinor), false],
    ["Total", money(totals.totalMinor), true],
  ]) {
    text(label, labelX, strong ? 11 : 10, strong ? bold : regular, strong ? COLORS.text : COLORS.muted);
    textRight(value, PAGE.width - MARGIN, strong ? 12 : 10, strong ? bold : regular);
    y -= strong ? 20 : 16;
    if (label === "Tax") {
      rule(y + 10);
      y -= 4;
    }
  }

  if (invoice.notes) {
    y -= 14;
    if (y < MARGIN + 60) newPage();
    text("Notes", MARGIN, 9, bold, COLORS.muted);
    y -= 14;
    for (const line of wrapText(invoice.notes, regular, 9, contentWidth)) {
      if (y < MARGIN) newPage();
      text(line, MARGIN, 9);
      y -= 13;
    }
  }

  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const footer = `${toLatin1(invoice.org.name)}  |  Page ${i + 1} of ${pages.length}`;
    p.drawText(footer, { x: MARGIN, y: 28, size: 8, font: regular, color: COLORS.muted });
  });

  return pdf.save();
}
