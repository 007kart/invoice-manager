import { describe, expect, it } from "vitest";
import { formatCompact, niceMax, ticks } from "@/lib/chart";
import { buildMonthSeries, percentOf } from "@/lib/report";
import { describeActivity, initials, timeAgo } from "@/lib/format";
import { formatWait, lockoutRemainingMs } from "@/lib/rate-limit";

describe("buildMonthSeries", () => {
  it("fills months with no activity with zeros and computes net", () => {
    const series = buildMonthSeries(
      "2026-03",
      4,
      [{ month: "2026-01", totalMinor: "500000" }, { month: "2026-03", totalMinor: 100 }],
      [{ month: "2026-03", totalMinor: "40" }, { month: "2025-12", totalMinor: "7" }],
    );
    expect(series).toEqual([
      { month: "2025-12", revenueMinor: 0, expensesMinor: 7, netMinor: -7 },
      { month: "2026-01", revenueMinor: 500000, expensesMinor: 0, netMinor: 500000 },
      { month: "2026-02", revenueMinor: 0, expensesMinor: 0, netMinor: 0 },
      { month: "2026-03", revenueMinor: 100, expensesMinor: 40, netMinor: 60 },
    ]);
  });

  it("ignores rows outside the window", () => {
    const series = buildMonthSeries("2026-03", 2, [{ month: "2020-01", totalMinor: 999 }], []);
    expect(series.every((m) => m.revenueMinor === 0)).toBe(true);
  });
});

describe("percentOf", () => {
  it("rounds to whole percents and guards against a zero total", () => {
    expect(percentOf(1, 3)).toBe(33);
    expect(percentOf(2, 3)).toBe(67);
    expect(percentOf(5, 0)).toBe(0);
    expect(percentOf(0, 10)).toBe(0);
  });
});

describe("chart helpers", () => {
  it("rounds the axis maximum up to a tidy number", () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(7)).toBe(10);
    expect(niceMax(10)).toBe(10);
    expect(niceMax(11)).toBe(20);
    expect(niceMax(23)).toBe(25);
    expect(niceMax(26)).toBe(50);
    expect(niceMax(744_580_00)).toBe(100_000_000);
  });

  it("makes evenly spaced ticks starting at zero", () => {
    expect(ticks(100, 4)).toEqual([0, 25, 50, 75, 100]);
  });

  it("prints compact axis labels", () => {
    expect(formatCompact(100_000_00, "INR")).toBe("1L");
    expect(formatCompact(250_000_00, "USD")).toBe("250K");
  });
});

describe("format helpers", () => {
  it("makes initials", () => {
    expect(initials("Priya Nair")).toBe("PN");
    expect(initials("cher")).toBe("C");
    expect(initials("a b c")).toBe("AB");
  });

  it("describes activity and falls back to the raw action", () => {
    expect(describeActivity("invoice.sent", { number: "BW-0007" })).toBe("sent invoice BW-0007");
    expect(describeActivity("expense.rejected", { description: "Taxi" })).toBe('rejected expense "Taxi"');
    expect(describeActivity("something.new", null)).toBe("something.new");
  });

  it("says how long ago something happened", () => {
    const now = new Date("2026-03-10T12:00:00Z");
    expect(timeAgo("2026-03-10T11:59:40Z", now)).toBe("just now");
    expect(timeAgo("2026-03-10T11:55:00Z", now)).toBe("5 minutes ago");
    expect(timeAgo("2026-03-10T11:00:00Z", now)).toBe("1 hour ago");
    expect(timeAgo("2026-03-07T12:00:00Z", now)).toBe("3 days ago");
    expect(timeAgo("2025-01-01T00:00:00Z", now)).toBe("2025-01-01");
  });
});

describe("login lockout", () => {
  const now = new Date("2026-03-10T12:00:00Z");
  const ago = (min) => new Date(now.getTime() - min * 60_000);
  const WINDOW = 15 * 60_000;

  it("allows sign-in below the limit", () => {
    expect(lockoutRemainingMs([ago(1), ago(2), ago(3), ago(4)], now, 5, WINDOW)).toBe(0);
  });

  it("locks at the limit until the oldest counted attempt leaves the window", () => {
    const remaining = lockoutRemainingMs([ago(1), ago(2), ago(3), ago(4), ago(10)], now, 5, WINDOW);
    expect(remaining).toBe(5 * 60_000);
  });

  it("ignores attempts outside the window", () => {
    expect(lockoutRemainingMs([ago(20), ago(21), ago(22), ago(23), ago(24)], now, 5, WINDOW)).toBe(0);
  });

  it("formats the wait", () => {
    expect(formatWait(30_000)).toBe("1 minute");
    expect(formatWait(5 * 60_000)).toBe("5 minutes");
  });
});
