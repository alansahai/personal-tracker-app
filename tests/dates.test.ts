import { describe, expect, it } from "vitest";
import {
  addCalendarDays,
  diffCalendarDays,
  getDeadlineStatus,
  getYearCalendarWeeks,
  isValidDateKey,
  toDateKeyInTimeZone,
} from "@/lib/dates";

describe("dates utilities & midnight IST handling", () => {
  it("handles midnight IST (UTC+05:30) boundary accurately", () => {
    // 2026-12-31T18:29:59Z === 2026-12-31 23:59:59 IST
    const beforeMidnightIst = new Date("2026-12-31T18:29:59.000Z");
    // 2026-12-31T18:30:00Z === 2027-01-01 00:00:00 IST
    const afterMidnightIst = new Date("2026-12-31T18:30:00.000Z");

    expect(toDateKeyInTimeZone(beforeMidnightIst, "Asia/Kolkata")).toBe(
      "2026-12-31"
    );
    expect(toDateKeyInTimeZone(afterMidnightIst, "Asia/Kolkata")).toBe(
      "2027-01-01"
    );
  });

  it("handles month rollover around midnight IST", () => {
    const endOfJanIst = new Date("2027-01-31T18:29:59.000Z");
    const startOfFebIst = new Date("2027-01-31T18:30:00.000Z");

    expect(toDateKeyInTimeZone(endOfJanIst, "Asia/Kolkata")).toBe(
      "2027-01-31"
    );
    expect(toDateKeyInTimeZone(startOfFebIst, "Asia/Kolkata")).toBe(
      "2027-02-01"
    );
  });

  it("validates leap-year vs non-leap-year dates", () => {
    expect(isValidDateKey("2028-02-29")).toBe(true);
    expect(isValidDateKey("2027-02-29")).toBe(false);
    expect(isValidDateKey("2027-02-30")).toBe(false);
    expect(isValidDateKey("2027-13-01")).toBe(false);
  });

  it("generates exact 365 days in 2027 and 366 days in leap year 2028", () => {
    const countDays = (year: number) =>
      getYearCalendarWeeks(year)
        .flat()
        .filter((d) => d !== null).length;

    expect(countDays(2027)).toBe(365);
    expect(countDays(2028)).toBe(366);
  });

  it("computes calendar day differences and additions cleanly", () => {
    expect(diffCalendarDays("2026-12-31", "2027-01-01")).toBe(1);
    expect(diffCalendarDays("2028-02-28", "2028-03-01")).toBe(2);
    expect(addCalendarDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("computes deadline urgency relative to provided todayKey", () => {
    expect(getDeadlineStatus("2027-01-09", "2027-01-10")).toEqual({
      label: "Overdue by 1d",
      urgency: "overdue",
      daysDiff: -1,
    });
    expect(getDeadlineStatus("2027-01-10", "2027-01-10")).toEqual({
      label: "Due today",
      urgency: "today",
      daysDiff: 0,
    });
    expect(getDeadlineStatus("2027-01-11", "2027-01-10")).toEqual({
      label: "Due tomorrow",
      urgency: "soon",
      daysDiff: 1,
    });
  });
});
