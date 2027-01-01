import { describe, expect, it } from "vitest";
import {
  addCalendarDays,
  deriveAvailableYears,
  diffCalendarDays,
  getDaysInYear,
  getDeadlineStatus,
  getNextRecurringDeadline,
  getYearCalendarWeeks,
  isLeapYear,
  isTaskAlertDue,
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

  it("validates leap-year vs non-leap-year dates and year day counts", () => {
    expect(isLeapYear(2028)).toBe(true);
    expect(isLeapYear(2027)).toBe(false);
    expect(getDaysInYear(2028)).toBe(366);
    expect(getDaysInYear(2027)).toBe(365);
    expect(isValidDateKey("2028-02-29")).toBe(true);
    expect(isValidDateKey("2027-02-29")).toBe(false);
    expect(isValidDateKey("2027-02-30")).toBe(false);
    expect(isValidDateKey("2027-13-01")).toBe(false);
  });

  it("derives available years dynamically from current year and data without hardcoding", () => {
    const years = deriveAvailableYears({
      currentYear: 2029,
      targetYear: 2030,
      dateKeys: ["2026-12-31", "2028-02-29"],
      summaryYears: [2027],
    });
    expect(years).toEqual([2026, 2027, 2028, 2029, 2030]);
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

  it("computes next recurring deadlines cleanly including weekdays and month-end clamping", () => {
    // 2027-01-01 is Friday -> next weekday is Monday 2027-01-04
    expect(getNextRecurringDeadline("2027-01-01", "weekdays")).toBe(
      "2027-01-04"
    );
    expect(getNextRecurringDeadline("2027-01-31T09:00", "monthly")).toBe(
      "2027-02-28T09:00"
    );
    expect(getNextRecurringDeadline("2027-01-10", "weekly")).toBe(
      "2027-01-17"
    );
  });

  it("evaluates reminder lead times and snoozes in isTaskAlertDue", () => {
    // Reminder due in 3 days with 3d lead time (4320 min) triggers today
    expect(
      isTaskAlertDue(
        {
          completed: false,
          deadline: "2027-01-13",
          isReminder: true,
          reminderMinutesBefore: 4320,
        },
        "2027-01-10"
      )
    ).toBe(true);

    // Snoozed past today is hidden
    expect(
      isTaskAlertDue(
        {
          completed: false,
          deadline: "2027-01-10",
          snoozedUntil: "2027-01-11",
          isReminder: true,
          reminderMinutesBefore: 30,
        },
        "2027-01-10"
      )
    ).toBe(false);
  });
});
