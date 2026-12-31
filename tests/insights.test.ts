import { describe, it, expect } from "vitest";
import { computeWeeklyInsights, getWeekKeyFromDate } from "@/lib/insights";
import { buildHabitLogDocId, HabitLogsByDate, RestDaysByDate } from "@/lib/scoring";
import { Habit, PlannerTask } from "@/types/tracker";

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: "h1",
    schemaVersion: 2,
    title: "Read 10 pages",
    description: "",
    type: "boolean",
    unit: "",
    minTarget: 1,
    stretchTarget: 1,
    startDate: "2027-01-04",
    schedule: { kind: "daily" },
    pinned: true,
    archived: false,
    archivedAt: null,
    createdAt: "2027-01-04T00:00:00Z",
    updatedAt: "2027-01-04T00:00:00Z",
    ...overrides,
  };
}

function addDoneLog(logsByDate: HabitLogsByDate, dateKey: string, habitId: string) {
  if (!logsByDate[dateKey]) logsByDate[dateKey] = {};
  logsByDate[dateKey][habitId] = {
    id: buildHabitLogDocId(dateKey, habitId),
    schemaVersion: 2,
    habitId,
    date: dateKey,
    habitType: "boolean",
    value: 1,
    minTargetSnapshot: 1,
    stretchTargetSnapshot: 1,
    note: "",
    updatedAt: `${dateKey}T12:00:00Z`,
  };
}

describe("weekly review and insights", () => {
  it("formats ISO week keys cleanly including year boundaries", () => {
    expect(getWeekKeyFromDate("2027-01-04")).toBe("2027-W01");
    expect(getWeekKeyFromDate("2027-01-01")).toBe("2026-W53");
  });

  it("calculates weekday consistency, trends, bottlenecks, and excludes rest days from breaks", () => {
    const habit = makeHabit();
    const logsByDate: HabitLogsByDate = {};
    const restDaysByDate: RestDaysByDate = {
      "2027-01-12": { date: "2027-01-12", reason: "Travel", createdAt: "2027-01-12T00:00:00Z" },
    };

    // Previous week W01 (2027-01-04 Mon .. 2027-01-10 Sun): complete Mon, Tue, Wed only (3/7 = 43%)
    addDoneLog(logsByDate, "2027-01-04", "h1");
    addDoneLog(logsByDate, "2027-01-05", "h1");
    addDoneLog(logsByDate, "2027-01-06", "h1");

    // Current week W02 (2027-01-11 Mon .. 2027-01-14 Thu):
    // Mon (11) done, Tue (12) rest day, Wed (13) done, Thu (14) today not yet logged -> 2/2 past/due non-rest days up to Wed or 2/3 incl today
    addDoneLog(logsByDate, "2027-01-11", "h1");
    addDoneLog(logsByDate, "2027-01-13", "h1");

    const tasks: PlannerTask[] = [
      {
        id: "t1",
        schemaVersion: 2,
        title: "Submit report",
        description: "",
        priority: "high",
        tag: "Work",
        deadline: "2027-01-13",
        completed: true,
        completedAt: "2027-01-13T14:00:00Z",
        completedDate: "2027-01-13",
        createdAt: "2027-01-05T00:00:00Z",
      },
    ];

    const report = computeWeeklyInsights({
      habits: [habit],
      logsByDate,
      restDaysByDate,
      tasks,
      todayKey: "2027-01-14",
      windowWeeks: 2,
    });

    expect(report.currentWeek.weekKey).toBe("2027-W02");
    expect(report.previousWeek.weekKey).toBe("2027-W01");
    expect(report.currentWeek.tasksCompleted).toBe(1);
    expect(report.currentWeek.restDaysUsed).toBe(1);
    // Trend is positive (67% vs 43%)
    expect(report.trendDeltaPercent).toBeGreaterThan(0);
    expect(report.trendDirection).toBe("up");

    // Mondays (Jan 4 & Jan 11) should be 100%, Sundays (Jan 10) 0%
    const mon = report.weekdayStats.find((w) => w.dayIndex === 1);
    const sun = report.weekdayStats.find((w) => w.dayIndex === 0);
    expect(mon?.ratePercent).toBe(100);
    expect(sun?.ratePercent).toBe(0);

    // Rest day 2027-01-12 must NOT appear in streak breaks
    expect(report.recentStreakBreaks.some((b) => b.dateKey === "2027-01-12")).toBe(false);
    // 2027-01-10 missed must appear in streak breaks
    expect(report.recentStreakBreaks.some((b) => b.dateKey === "2027-01-10")).toBe(true);
    expect(report.bottlenecks[0]?.habitId).toBe("h1");
  });
});
