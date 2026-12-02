import { describe, expect, it } from "vitest";
import {
  bpsToPercentText,
  calculateTotals,
  formatMoney,
  formatMoneyCode,
  minorToInput,
  parseMoney,
  parseTaxRate,
  taxOn,
} from "@/lib/money";

describe("parseMoney", () => {
  it.each([
    ["0", 0],
    ["12", 1200],
    ["12.5", 1250],
    ["12.05", 1205],
    ["1,234.50", 123450],
    ["100,000", 10_000_000],
    ["  7.00 ", 700],
    [".5", null],
    ["1.234", null],
    ["-5", null],
    ["12,34", null],
    ["1e3", null],
    ["abc", null],
    ["", null],
    [null, null],
  ])("parses %j as %j", (input, expected) => {
    expect(parseMoney(input)).toBe(expected);
  });

  it("never loses a cent to floating point", () => {
    // 0.1 + 0.2 style traps: 19.99 * 100 is 1998.9999999999998 in floating point.
    expect(parseMoney("19.99")).toBe(1999);
    expect(parseMoney("1.15")).toBe(115);
    expect(parseMoney("8.20")).toBe(820);
  });

  it("rejects amounts too large to represent exactly", () => {
    expect(parseMoney("999999999999999999")).toBeNull();
  });
});

describe("minorToInput", () => {
  it("formats minor units for an input", () => {
    expect(minorToInput(123450)).toBe("1234.50");
    expect(minorToInput(5)).toBe("0.05");
    expect(minorToInput(0)).toBe("0.00");
  });

  it("round-trips with parseMoney", () => {
    for (const minor of [0, 1, 99, 100, 101, 123456789]) expect(parseMoney(minorToInput(minor))).toBe(minor);
  });
});

describe("tax rates", () => {
  it.each([
    ["", 0],
    ["0", 0],
    ["18", 1800],
    ["12.5", 1250],
    ["100", 10_000],
    ["100.01", null],
    ["101", null],
    ["-1", null],
    ["abc", null],
    ["12.345", null],
  ])("parses %j as %j basis points", (input, expected) => {
    expect(parseTaxRate(input)).toBe(expected);
  });

  it("prints basis points as a percentage", () => {
    expect(bpsToPercentText(1800)).toBe("18");
    expect(bpsToPercentText(1250)).toBe("12.5");
    expect(bpsToPercentText(525)).toBe("5.25");
    expect(bpsToPercentText(0)).toBe("0");
  });
});

describe("taxOn", () => {
  it("rounds half up to a whole minor unit", () => {
    expect(taxOn(10_000, 1800)).toBe(1800);
    expect(taxOn(1_001, 1800)).toBe(180); // 180.18
    expect(taxOn(1_003, 1800)).toBe(181); // 180.54
    expect(taxOn(50, 1000)).toBe(5);
    expect(taxOn(5, 1000)).toBe(1); // 0.5 rounds up
    expect(taxOn(4, 1000)).toBe(0); // 0.4 rounds down
    expect(taxOn(12345, 0)).toBe(0);
  });
});

describe("calculateTotals", () => {
  it("adds up quantities, prices and per-line tax", () => {
    const result = calculateTotals([
      { quantity: 2, unitPriceMinor: 150_000, taxRateBps: 1800 },
      { quantity: 1, unitPriceMinor: 99_999, taxRateBps: 500 },
      { quantity: 3, unitPriceMinor: 1_000, taxRateBps: 0 },
    ]);
    expect(result.lines.map((l) => l.amountMinor)).toEqual([300_000, 99_999, 3_000]);
    expect(result.lines.map((l) => l.taxMinor)).toEqual([54_000, 5_000, 0]); // 4999.95 -> 5000
    expect(result.subtotalMinor).toBe(402_999);
    expect(result.taxMinor).toBe(59_000);
    expect(result.totalMinor).toBe(461_999);
  });

  it("always satisfies total = subtotal + tax and sums its own lines", () => {
    const lines = Array.from({ length: 40 }, (_, i) => ({ quantity: (i % 5) + 1, unitPriceMinor: 1_037 + i * 13, taxRateBps: [0, 500, 1200, 1800][i % 4] }));
    const t = calculateTotals(lines);
    expect(t.totalMinor).toBe(t.subtotalMinor + t.taxMinor);
    expect(t.lines.reduce((a, l) => a + l.amountMinor, 0)).toBe(t.subtotalMinor);
    expect(t.lines.reduce((a, l) => a + l.taxMinor, 0)).toBe(t.taxMinor);
  });

  it("handles an empty list", () => {
    expect(calculateTotals([])).toEqual({ lines: [], subtotalMinor: 0, taxMinor: 0, totalMinor: 0 });
  });
});

describe("formatting", () => {
  it("groups INR digits the Indian way", () => {
    expect(formatMoney(11_800_000, "INR")).toBe("₹1,18,000.00");
  });

  it("formats USD with US grouping", () => {
    expect(formatMoney(123_456, "USD")).toBe("$1,234.56");
  });

  it("uses the ISO code for the PDF", () => {
    expect(formatMoneyCode(11_800_000, "INR")).toBe("INR 1,18,000.00");
    expect(formatMoneyCode(-250, "USD")).toBe("-USD 2.50");
  });
});
