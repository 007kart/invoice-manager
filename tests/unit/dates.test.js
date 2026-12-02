import { describe, expect, it } from "vitest";
import { addDays, addMonths, formatDate, formatMonth, isValidISODate, isValidMonth, lastMonths, monthOf, monthRange, todayISO } from "@/lib/dates";

describe("dates", () => {
  it("validates calendar dates", () => {
    expect(isValidISODate("2026-02-28")).toBe(true);
    expect(isValidISODate("2028-02-29")).toBe(true);
    expect(isValidISODate("2026-02-29")).toBe(false);
    expect(isValidISODate("2026-13-01")).toBe(false);
    expect(isValidISODate("2026-1-1")).toBe(false);
    expect(isValidISODate("")).toBe(false);
    expect(isValidISODate(null)).toBe(false);
  });

  it("validates months", () => {
    expect(isValidMonth("2026-12")).toBe(true);
    expect(isValidMonth("2026-00")).toBe(false);
    expect(isValidMonth("2026-13")).toBe(false);
    expect(isValidMonth("2026-1")).toBe(false);
  });

  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-25", 10)).toBe("2027-01-04");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("finds month ranges, including leap years", () => {
    expect(monthRange("2026-02")).toEqual({ start: "2026-02-01", end: "2026-02-28" });
    expect(monthRange("2028-02")).toEqual({ start: "2028-02-01", end: "2028-02-29" });
    expect(monthRange("2026-12")).toEqual({ start: "2026-12-01", end: "2026-12-31" });
  });

  it("moves between months", () => {
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-05", 0)).toBe("2026-05");
  });

  it("lists the last N months, oldest first", () => {
    expect(lastMonths("2026-02", 4)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
    expect(lastMonths("2026-02", 1)).toEqual(["2026-02"]);
  });

  it("uses UTC for today, so the date doesn't depend on the server's time zone", () => {
    expect(todayISO(new Date("2026-03-04T23:59:59Z"))).toBe("2026-03-04");
    expect(monthOf("2026-03-04")).toBe("2026-03");
  });

  it("formats dates and months", () => {
    expect(formatDate("2026-03-04")).toBe("4 Mar 2026");
    expect(formatDate(null)).toBe("");
    expect(formatMonth("2026-03")).toBe("Mar 2026");
    expect(formatMonth("2026-03", true)).toBe("March 2026");
  });
});
