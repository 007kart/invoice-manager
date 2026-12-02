/**
 * Money is always handled as an integer number of minor units (paise, cents), never as a float,
 * so totals add up exactly. Tax rates are basis points (1800 = 18%).
 */

const DECIMAL_INPUT = /^\d{1,3}(,\d{3})*(\.\d{1,2})?$|^\d+(\.\d{1,2})?$/;

/** "1,234.50" -> 123450. Returns null for anything that is not a plain non-negative amount. */
export function parseMoney(input) {
  const text = String(input ?? "").trim();
  if (!DECIMAL_INPUT.test(text)) return null;
  const [whole, fraction = ""] = text.replace(/,/g, "").split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(minor) ? minor : null;
}

/** 123450 -> "1234.50", the plain form used in inputs. */
export function minorToInput(minor) {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** "18" or "12.5" -> basis points (1800, 1250). Returns null when invalid or above 100%. */
export function parseTaxRate(input) {
  const text = String(input ?? "").trim();
  if (text === "") return 0;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return null;
  const bps = Math.round(Number(text) * 100);
  return bps <= 10_000 ? bps : null;
}

export function bpsToPercentText(bps) {
  const percent = bps / 100;
  return Number.isInteger(percent) ? String(percent) : percent.toFixed(2).replace(/0$/, "");
}

/** Display text such as "₹1,18,000.00". Indian digit grouping is used for INR. */
export function formatMoney(minor, currency = "INR") {
  const locale = currency === "INR" ? "en-IN" : "en-US";
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / 100);
}

/** Same, with the ISO code instead of the symbol, for the PDF (its built-in font has no rupee sign). */
export function formatMoneyCode(minor, currency = "INR") {
  const locale = currency === "INR" ? "en-IN" : "en-US";
  const number = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    Math.abs(minor) / 100,
  );
  return `${minor < 0 ? "-" : ""}${currency} ${number}`;
}

/** Tax on an amount, rounded half up to a whole minor unit. */
export function taxOn(amountMinor, rateBps) {
  return Math.floor((amountMinor * rateBps + 5_000) / 10_000);
}

/**
 * Totals for a list of lines { quantity, unitPriceMinor, taxRateBps }. Tax is rounded per line, so the
 * numbers printed on the invoice always add up to its total.
 */
export function calculateTotals(lines) {
  let subtotalMinor = 0;
  let taxMinor = 0;
  const computed = lines.map((line) => {
    const amountMinor = line.quantity * line.unitPriceMinor;
    const lineTaxMinor = taxOn(amountMinor, line.taxRateBps);
    subtotalMinor += amountMinor;
    taxMinor += lineTaxMinor;
    return { ...line, amountMinor, taxMinor: lineTaxMinor };
  });
  return { lines: computed, subtotalMinor, taxMinor, totalMinor: subtotalMinor + taxMinor };
}
