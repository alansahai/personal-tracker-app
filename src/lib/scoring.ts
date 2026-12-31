import {
  Habit,
  HabitLog,
  PlannerTask,
  RestDay,
  YearSummary,
} from "@/types/tracker";
import {
  addCalendarDays,
  diffCalendarDays,
  getDayOfWeek,
  getDaysInYear,
  getIsoWeekBounds,
  toLocalDateKey,
} from "./dates";

export type ContributionLevel = 0 | 1 | 2 | 3 | 4;

export type HabitLogsByDate = Record<string, Record<string, HabitLog>>;
export type RestDaysByDate = Record<string, RestDay>;

export function buildHabitLogDocId(dateKey: string, habitId: string): string {
  return `${dateKey}__${habitId}`;
}

export function deriveHabitLogStatus(
  log: Pick<
    HabitLog,
    "habitType" | "value" | "minTargetSnapshot" | "stretchTargetSnapshot"
  >
): { completed: boolean; stretched: boolean } {
  const min = Math.max(1, log.minTargetSnapshot);
  const stretch = Math.max(min, log.stretchTargetSnapshot);
  const completed = log.value >= min;
  if (!completed) {
    return { completed: false, stretched: false };
  }
  const stretched =
    log.habitType === "boolean" || (stretch > min && log.value >= stretch);
  return { completed: true, stretched };
}

export function isHabitActiveOnDate(habit: Habit, dateKey: string): boolean {
  if (dateKey < habit.startDate) return false;
  if (habit.archivedAt !== null && dateKey >= habit.archivedAt) return false;
  return true;
}

/**
 * Counts how many days in the Mon-Sun week containing `dateKey` a habit met its minimum.
 */
export function countHabitCompletionsInWeek(
  habitId: string,
  dateKey: string,
  logsByDate: HabitLogsByDate
): number {
  const { startKey, endKey } = getIsoWeekBounds(dateKey);
  let count = 0;
  let cursor = startKey;
  while (cursor <= endKey) {
    const log = logsByDate[cursor]?.[habitId];
    if (log && deriveHabitLogStatus(log).completed) {
      count++;
    }
    cursor = addCalendarDays(cursor, 1);
  }
  return count;
}

/**
 * Determines whether a habit is scheduled / due on `dateKey`.
 * - `daily`: every active day
 * - `weekdays`: only on configured days of week (0=Sun..6=Sat)
 * - `weekly_count`: due until the weekly `timesPerWeek` quota is already satisfied
 */
export function isHabitDueOnDate(
  habit: Habit,
  dateKey: string,
  logsByDate: HabitLogsByDate
): boolean {
  if (!isHabitActiveOnDate(habit, dateKey)) return false;
  const schedule = habit.schedule || { kind: "daily" };
  if (schedule.kind === "daily") return true;
  if (schedule.kind === "weekdays") {
    return schedule.days.includes(getDayOfWeek(dateKey));
  }
  if (schedule.kind === "weekly_count") {
    const loggedOnDate = Boolean(
      logsByDate[dateKey]?.[habit.id] &&
        deriveHabitLogStatus(logsByDate[dateKey][habit.id]).completed
    );
    if (loggedOnDate) return true;
    const weekDone = countHabitCompletionsInWeek(habit.id, dateKey, logsByDate);
    return weekDone < schedule.timesPerWeek;
  }
  return true;
}

export function formatScheduleLabel(habit: Habit): string {
  const schedule = habit.schedule || { kind: "daily" };
  if (schedule.kind === "daily") return "Every day";
  if (schedule.kind === "weekdays") {
    const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return schedule.days.map((d) => names[d]).join(", ");
  }
  return `${schedule.timesPerWeek}x / week`;
}

/**
 * Computes a 0..4 contribution level for `dateKey` using habits due on that date
 * and snapshotted targets saved on each HabitLog.
 */
export function computeDayLevel(
  dateKey: string,
  habits: Habit[],
  logsByDate: HabitLogsByDate,
  restDaysByDate: RestDaysByDate = {}
): {
  level: ContributionLevel;
  completedCount: number;
  stretchCount: number;
  totalActive: number;
  isRestDay: boolean;
} {
  const isRestDay = Boolean(restDaysByDate[dateKey]);
  const activeOnDay = habits.filter((h) => isHabitActiveOnDate(h, dateKey));
  if (activeOnDay.length === 0) {
    return {
      level: 0,
      completedCount: 0,
      stretchCount: 0,
      totalActive: 0,
      isRestDay,
    };
  }

  const dueOnDay = activeOnDay.filter((h) =>
    isHabitDueOnDate(h, dateKey, logsByDate)
  );
  const dayEntries = logsByDate[dateKey] || {};

  let completedCount = 0;
  let stretchCount = 0;

  for (const habit of activeOnDay) {
    const log = dayEntries[habit.id];
    if (!log) continue;
    const status = deriveHabitLogStatus(log);
    if (status.completed) {
      completedCount++;
      if (status.stretched) {
        stretchCount++;
      }
    }
  }

  const denominator = dueOnDay.length > 0 ? dueOnDay.length : activeOnDay.length;

  if (completedCount === 0) {
    return {
      level: 0,
      completedCount: 0,
      stretchCount: 0,
      totalActive: dueOnDay.length,
      isRestDay,
    };
  }

  const ratio = completedCount / denominator;
  let level: ContributionLevel = 1;
  if (ratio >= 1 && stretchCount > 0) {
    level = 4;
  } else if (ratio >= 1) {
    level = 3;
  } else if (ratio >= 0.5) {
    level = 2;
  } else {
    level = 1;
  }

  const targetList = dueOnDay.length > 0 ? dueOnDay : activeOnDay;
  const hasQuantHabit = targetList.some((h) => h.type !== "boolean");
  if (!hasQuantHabit && ratio >= 1) {
    level = 4;
  }

  return {
    level,
    completedCount,
    stretchCount,
    totalActive: dueOnDay.length,
    isRestDay,
  };
}

export function countCompletedDaysInYear(
  year: number,
  habits: Habit[],
  logsByDate: HabitLogsByDate,
  habitId?: string
): { completedDays: number; daysInYear: number; totalUnits: number } {
  const prefix = `${year}-`;
  const targetHabits = habitId
    ? habits.filter((h) => h.id === habitId)
    : habits;
  let completedDays = 0;
  let totalUnits = 0;

  for (const [dateKey, dayEntries] of Object.entries(logsByDate)) {
    if (!dateKey.startsWith(prefix)) continue;
    let dayDone = false;
    for (const h of targetHabits) {
      const log = dayEntries[h.id];
      if (!log) continue;
      if (habitId) totalUnits += log.value;
      if (isHabitActiveOnDate(h, dateKey) && deriveHabitLogStatus(log).completed) {
        dayDone = true;
      }
    }
    if (dayDone) completedDays++;
  }

  return {
    completedDays,
    daysInYear: getDaysInYear(year),
    totalUnits,
  };
}

export function computeYearSummary(
  year: number,
  habits: Habit[],
  logsByDate: HabitLogsByDate,
  updatedAt: string = new Date().toISOString()
): YearSummary {
  const prefix = `${year}-`;
  let totalCheckIns = 0;
  let activeDays = 0;
  let stretchHits = 0;
  const habitDaysCompleted: Record<string, number> = {};
  const habitTotalValues: Record<string, number> = {};

  for (const [dateKey, dayEntries] of Object.entries(logsByDate)) {
    if (!dateKey.startsWith(prefix)) continue;
    const dayStats = computeDayLevel(dateKey, habits, logsByDate);
    if (dayStats.completedCount > 0) {
      activeDays++;
      totalCheckIns += dayStats.completedCount;
      stretchHits += dayStats.stretchCount;
    }

    for (const [hId, log] of Object.entries(dayEntries)) {
      habitTotalValues[hId] = (habitTotalValues[hId] || 0) + log.value;
      const habit = habits.find((h) => h.id === hId);
      if (
        habit &&
        isHabitActiveOnDate(habit, dateKey) &&
        deriveHabitLogStatus(log).completed
      ) {
        habitDaysCompleted[hId] = (habitDaysCompleted[hId] || 0) + 1;
      }
    }
  }

  return {
    year,
    totalCheckIns,
    activeDays,
    stretchHits,
    habitDaysCompleted,
    habitTotalValues,
    updatedAt,
  };
}

/**
 * Computes current & longest streak respecting schedules and bounded rest days.
 * - Unscheduled days (e.g. weekend for a Mon-Fri habit) do not break a streak.
 * - Explicit rest days preserve a streak without inflating completed day counts.
 */
export function computeStreaks(
  habits: Habit[],
  logsByDate: HabitLogsByDate,
  habitId?: string,
  todayKey: string = toLocalDateKey(new Date()),
  restDaysByDate: RestDaysByDate = {}
): { current: number; longest: number; totalDays: number } {
  const targetHabits = habitId
    ? habits.filter((h) => h.id === habitId)
    : habits;

  if (targetHabits.length === 0) {
    return { current: 0, longest: 0, totalDays: 0 };
  }

  const isDayDone = (dateKey: string): boolean => {
    const dayEntries = logsByDate[dateKey];
    if (!dayEntries) return false;
    return targetHabits.some((h) => {
      if (!isHabitActiveOnDate(h, dateKey)) return false;
      const log = dayEntries[h.id];
      return log ? deriveHabitLogStatus(log).completed : false;
    });
  };

  const isDayExcused = (dateKey: string): boolean => {
    if (restDaysByDate[dateKey]) return true;
    const anyActive = targetHabits.some((h) => isHabitActiveOnDate(h, dateKey));
    if (!anyActive) return false;
    // Excused if NO target habit is due on this date (e.g. non-scheduled weekday or weekly quota met)
    return targetHabits.every((h) => !isHabitDueOnDate(h, dateKey, logsByDate));
  };

  // Compute earliest startDate to scan safely up to todayKey
  let minStart = todayKey;
  for (const h of targetHabits) {
    if (h.startDate && h.startDate < minStart) minStart = h.startDate;
  }
  for (const dk of Object.keys(logsByDate)) {
    if (dk < minStart) minStart = dk;
  }

  const totalDays = Object.keys(logsByDate).filter((dk) => isDayDone(dk)).length;

  let longest = 0;
  let running = 0;
  let cursor = minStart;
  const maxSpan = Math.min(4000, Math.max(0, diffCalendarDays(minStart, todayKey)) + 1);
  for (let i = 0; i < maxSpan; i++) {
    if (isDayDone(cursor)) {
      running++;
      if (running > longest) longest = running;
    } else if (!isDayExcused(cursor)) {
      running = 0;
    }
    cursor = addCalendarDays(cursor, 1);
  }

  // Current streak backwards from today (skip today if not done yet)
  let current = 0;
  let backKey = todayKey;
  if (!isDayDone(backKey)) {
    backKey = addCalendarDays(backKey, -1);
  }
  for (let i = 0; i < maxSpan && backKey >= minStart; i++) {
    if (isDayDone(backKey)) {
      current++;
    } else if (!isDayExcused(backKey)) {
      break;
    }
    backKey = addCalendarDays(backKey, -1);
  }

  return { current, longest, totalDays };
}

export interface MonthlyRecap {
  monthLabel: string;
  monthKey: string; // YYYY-MM
  activeDays: number;
  elapsedDays: number;
  daysInMonth: number;
  consistencyPct: number;
  totalHabitCheckIns: number;
  stretchHits: number;
  tasksCompleted: number;
}

export function computeMonthlyRecap(
  year: number,
  monthIndex: number, // 0..11
  habits: Habit[],
  logsByDate: HabitLogsByDate,
  tasks: PlannerTask[],
  todayKey: string = toLocalDateKey(new Date()),
  restDaysByDate: RestDaysByDate = {}
): MonthlyRecap {
  const monthDate = new Date(year, monthIndex, 1);
  const monthLabel = monthDate.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  const monthKey = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const todayMonthKey = todayKey.slice(0, 7);
  let elapsedDays = daysInMonth;
  if (monthKey === todayMonthKey) {
    elapsedDays = Math.min(daysInMonth, Math.max(1, Number(todayKey.slice(8, 10))));
  } else if (monthKey > todayMonthKey) {
    elapsedDays = 0;
  }

  let activeDays = 0;
  let totalHabitCheckIns = 0;
  let stretchHits = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const dk = `${monthKey}-${String(d).padStart(2, "0")}`;
    const res = computeDayLevel(dk, habits, logsByDate, restDaysByDate);
    if (res.completedCount > 0) {
      activeDays++;
      totalHabitCheckIns += res.completedCount;
      stretchHits += res.stretchCount;
    }
  }

  const tasksCompleted = tasks.filter((t) => {
    if (!t.completed) return false;
    if (t.completedDate) return t.completedDate.startsWith(monthKey);
    if (t.completedAt) {
      return toLocalDateKey(new Date(t.completedAt)).startsWith(monthKey);
    }
    return false;
  }).length;

  const consistencyPct =
    elapsedDays > 0
      ? Math.min(100, Math.round((activeDays / elapsedDays) * 100))
      : 0;

  return {
    monthLabel,
    monthKey,
    activeDays,
    elapsedDays,
    daysInMonth,
    consistencyPct,
    totalHabitCheckIns,
    stretchHits,
    tasksCompleted,
  };
}
