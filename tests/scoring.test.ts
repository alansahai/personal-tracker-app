import { describe, expect, it } from "vitest";
import { Habit, HabitLog, PlannerTask } from "@/types/tracker";
import {
  computeDayLevel,
  computeMonthlyRecap,
  computeStreaks,
  computeYearSummary,
  countCompletedDaysInYear,
  deriveHabitLogStatus,
  HabitLogsByDate,
  isHabitActiveOnDate,
  isHabitDueOnDate,
} from "@/lib/scoring";

function makeHabit(overrides: Partial<Habit>): Habit {
  return {
    id: "h1",
    schemaVersion: 2,
    title: "Read Book",
    description: "",
    type: "count",
    unit: "pages",
    minTarget: 3,
    stretchTarget: 10,
    startDate: "2027-01-01",
    pinned: true,
    archived: false,
    archivedAt: null,
    createdAt: "2027-01-01T00:00:00.000Z",
    updatedAt: "2027-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeLog(overrides: Partial<HabitLog>): HabitLog {
  const date = overrides.date || "2027-01-01";
  const habitId = overrides.habitId || "h1";
  return {
    id: `${date}__${habitId}`,
    schemaVersion: 2,
    habitId,
    date,
    habitType: "count",
    value: 3,
    minTargetSnapshot: 3,
    stretchTargetSnapshot: 10,
    note: "",
    updatedAt: "2027-01-01T12:00:00.000Z",
    ...overrides,
  };
}

describe("scoring, target snapshots, and active date windows", () => {
  it("derives completion and stretch strictly from value and snapshots", () => {
    expect(
      deriveHabitLogStatus({
        habitType: "count",
        value: 2,
        minTargetSnapshot: 3,
        stretchTargetSnapshot: 10,
      })
    ).toEqual({ completed: false, stretched: false });

    expect(
      deriveHabitLogStatus({
        habitType: "count",
        value: 3,
        minTargetSnapshot: 3,
        stretchTargetSnapshot: 10,
      })
    ).toEqual({ completed: true, stretched: false });

    expect(
      deriveHabitLogStatus({
        habitType: "count",
        value: 10,
        minTargetSnapshot: 3,
        stretchTargetSnapshot: 10,
      })
    ).toEqual({ completed: true, stretched: true });
  });

  it("does NOT rescore past logs when habit targets are edited later", () => {
    // User raised minTarget from 3 to 20 in February, but Jan 1 log snapshotted min=3
    const editedHabit = makeHabit({ minTarget: 20, stretchTarget: 40 });
    const logs: HabitLogsByDate = {
      "2027-01-01": {
        h1: makeLog({
          date: "2027-01-01",
          value: 5,
          minTargetSnapshot: 3,
          stretchTargetSnapshot: 10,
        }),
      },
    };

    const res = computeDayLevel("2027-01-01", [editedHabit], logs);
    expect(res.completedCount).toBe(1);
    expect(res.level).toBe(3);
  });

  it("scores each day only against habits active on that date [startDate, archivedAt)", () => {
    const janHabit = makeHabit({ id: "h1", startDate: "2027-01-01" });
    const julHabit = makeHabit({ id: "h2", startDate: "2027-07-01" });
    const archivedHabit = makeHabit({
      id: "h3",
      startDate: "2027-01-01",
      archived: true,
      archivedAt: "2027-02-01",
    });

    expect(isHabitActiveOnDate(julHabit, "2027-01-15")).toBe(false);
    expect(isHabitActiveOnDate(julHabit, "2027-07-01")).toBe(true);
    expect(isHabitActiveOnDate(archivedHabit, "2027-01-31")).toBe(true);
    expect(isHabitActiveOnDate(archivedHabit, "2027-02-01")).toBe(false);

    const logs: HabitLogsByDate = {
      "2027-01-15": {
        h1: makeLog({ date: "2027-01-15", habitId: "h1", value: 10 }),
        h3: makeLog({ date: "2027-01-15", habitId: "h3", value: 10 }),
      },
    };

    // On 2027-01-15, h1 and h3 are active; h2 has not started yet -> 2/2 = level 4
    const janRes = computeDayLevel(
      "2027-01-15",
      [janHabit, julHabit, archivedHabit],
      logs
    );
    expect(janRes.totalActive).toBe(2);
    expect(janRes.completedCount).toBe(2);
    expect(janRes.level).toBe(4);
  });

  it("computes streaks accurately across month boundaries", () => {
    const h = makeHabit({ id: "h1", startDate: "2027-01-01" });
    const logs: HabitLogsByDate = {
      "2027-01-30": { h1: makeLog({ date: "2027-01-30", value: 3 }) },
      "2027-01-31": { h1: makeLog({ date: "2027-01-31", value: 3 }) },
      "2027-02-01": { h1: makeLog({ date: "2027-02-01", value: 3 }) },
      "2027-02-03": { h1: makeLog({ date: "2027-02-03", value: 3 }) },
    };

    const streaks = computeStreaks([h], logs, "h1", "2027-02-04");
    expect(streaks).toEqual({ current: 1, longest: 3, totalDays: 4 });
  });

  it("uses local completedDate for monthly task count (preventing UTC month drift)", () => {
    const h = makeHabit({ id: "h1", startDate: "2027-01-01" });
    const tasks: PlannerTask[] = [
      {
        id: "t1",
        schemaVersion: 2,
        title: "Midnight IST ship",
        description: "",
        priority: "high",
        tag: "Dev",
        deadline: "2027-02-01",
        completed: true,
        // 00:30 IST on Feb 1 == Jan 31 19:00 UTC
        completedAt: "2027-01-31T19:00:00.000Z",
        completedDate: "2027-02-01",
        createdAt: "2027-01-25T10:00:00.000Z",
      },
    ];

    const jan = computeMonthlyRecap(2027, 0, [h], {}, tasks, "2027-03-01");
    const feb = computeMonthlyRecap(2027, 1, [h], {}, tasks, "2027-03-01");

    expect(jan.tasksCompleted).toBe(0);
    expect(feb.tasksCompleted).toBe(1);
  });

  it("computes elapsed-day consistency for in-progress month and scopes year counts", () => {
    const h = makeHabit({ id: "h1", startDate: "2027-01-01" });
    const logs: HabitLogsByDate = {
      "2027-01-01": { h1: makeLog({ date: "2027-01-01", value: 4 }) },
      "2027-01-02": { h1: makeLog({ date: "2027-01-02", value: 12 }) },
      "2028-02-29": { h1: makeLog({ date: "2028-02-29", value: 6 }) },
    };

    // On Jan 2, 2 of 2 elapsed days active = 100% (not 2/31 = 6%)
    const janInProgress = computeMonthlyRecap(
      2027,
      0,
      [h],
      logs,
      [],
      "2027-01-02"
    );
    expect(janInProgress.elapsedDays).toBe(2);
    expect(janInProgress.consistencyPct).toBe(100);

    // Leap year 2028 counts only 2028 logs out of 366 days
    expect(countCompletedDaysInYear(2028, [h], logs, "h1")).toEqual({
      completedDays: 1,
      daysInYear: 366,
      totalUnits: 6,
    });

    const summary2027 = computeYearSummary(2027, [h], logs);
    expect(summary2027.activeDays).toBe(2);
    expect(summary2027.stretchHits).toBe(1);
    expect(summary2027.habitTotalValues.h1).toBe(16);
  });

  it("handles weekday schedules, N-times-per-week schedules, and rest days without breaking streaks", () => {
    // Mon-Fri habit (days 1..5): Sat/Sun (Jan 2, Jan 3 2027) should not break streak
    const weekdayHabit = makeHabit({
      id: "wd",
      startDate: "2027-01-01",
      schedule: { kind: "weekdays", days: [1, 2, 3, 4, 5] },
    });
    const wdLogs: HabitLogsByDate = {
      "2027-01-01": { wd: makeLog({ date: "2027-01-01", habitId: "wd", value: 3 }) },
      "2027-01-04": { wd: makeLog({ date: "2027-01-04", habitId: "wd", value: 3 }) },
    };
    expect(isHabitDueOnDate(weekdayHabit, "2027-01-02", wdLogs)).toBe(false); // Sat
    expect(
      computeStreaks([weekdayHabit], wdLogs, "wd", "2027-01-04").current
    ).toBe(2);

    // Daily habit with rest day on Jan 2 preserves streak across Jan 1 -> Jan 3
    const dailyHabit = makeHabit({ id: "d1", startDate: "2027-01-01" });
    const dLogs: HabitLogsByDate = {
      "2027-01-01": { d1: makeLog({ date: "2027-01-01", habitId: "d1", value: 3 }) },
      "2027-01-03": { d1: makeLog({ date: "2027-01-03", habitId: "d1", value: 3 }) },
    };
    const streaksWithRest = computeStreaks(
      [dailyHabit],
      dLogs,
      "d1",
      "2027-01-03",
      {
        "2027-01-02": {
          date: "2027-01-02",
          reason: "Recovery",
          createdAt: "2027-01-02T00:00:00.000Z",
        },
      }
    );
    expect(streaksWithRest.current).toBe(2);
    expect(streaksWithRest.longest).toBe(2);
  });
});
