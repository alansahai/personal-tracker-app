import { Habit, HabitLog, PlannerTask } from "@/types/tracker";
import { addCalendarDays, diffCalendarDays, toLocalDateKey } from "./dates";

export type ContributionLevel = 0 | 1 | 2 | 3 | 4;

export type HabitLogsByDate = Record<string, Record<string, HabitLog>>;

export function buildHabitLogDocId(dateKey: string, habitId: string): string {
  return `${dateKey}__${habitId}`;
}

/**
 * Derives completion and stretch status strictly from `value` and
 * the log's snapshotted min/stretch targets — never from a separate boolean.
 */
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

/**
 * A habit counts toward a date only if that date is within `[startDate, archivedAt)`.
 */
export function isHabitActiveOnDate(habit: Habit, dateKey: string): boolean {
  if (dateKey < habit.startDate) return false;
  if (habit.archivedAt !== null && dateKey >= habit.archivedAt) return false;
  return true;
}

/**
 * Computes a 0..4 contribution level for a given day using ONLY habits active on `dateKey`
 * and ONLY snapshotted targets saved on each HabitLog.
 */
export function computeDayLevel(
  dateKey: string,
  habits: Habit[],
  logsByDate: HabitLogsByDate
): {
  level: ContributionLevel;
  completedCount: number;
  stretchCount: number;
  totalActive: number;
} {
  const activeOnDay = habits.filter((h) => isHabitActiveOnDate(h, dateKey));
  if (activeOnDay.length === 0) {
    return { level: 0, completedCount: 0, stretchCount: 0, totalActive: 0 };
  }

  const dayEntries = logsByDate[dateKey];
  if (!dayEntries) {
    return {
      level: 0,
      completedCount: 0,
      stretchCount: 0,
      totalActive: activeOnDay.length,
    };
  }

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

  if (completedCount === 0) {
    return {
      level: 0,
      completedCount: 0,
      stretchCount: 0,
      totalActive: activeOnDay.length,
    };
  }

  const ratio = completedCount / activeOnDay.length;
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

  // If all active habits on this date are boolean and all are completed, award level 4
  const hasQuantHabit = activeOnDay.some((h) => h.type !== "boolean");
  if (!hasQuantHabit && ratio >= 1) {
    level = 4;
  }

  return {
    level,
    completedCount,
    stretchCount,
    totalActive: activeOnDay.length,
  };
}

/**
 * Computes current & longest streak for a specific habit (or overall across habits active each day).
 */
export function computeStreaks(
  habits: Habit[],
  logsByDate: HabitLogsByDate,
  habitId?: string,
  todayKey: string = toLocalDateKey(new Date())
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

  const allDates = Object.keys(logsByDate).sort();
  let totalDays = 0;
  let longest = 0;
  let running = 0;
  let prevKey: string | null = null;

  for (const dk of allDates) {
    if (!isDayDone(dk)) continue;
    totalDays++;
    if (prevKey) {
      const diff = diffCalendarDays(prevKey, dk);
      running = diff === 1 ? running + 1 : 1;
    } else {
      running = 1;
    }
    if (running > longest) longest = running;
    prevKey = dk;
  }

  let current = 0;
  let cursorKey = todayKey;
  if (!isDayDone(cursorKey)) {
    cursorKey = addCalendarDays(cursorKey, -1);
  }
  while (isDayDone(cursorKey)) {
    current++;
    cursorKey = addCalendarDays(cursorKey, -1);
  }

  return { current, longest, totalDays };
}

export interface MonthlyRecap {
  monthLabel: string;
  monthKey: string; // YYYY-MM
  activeDays: number;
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
  tasks: PlannerTask[]
): MonthlyRecap {
  const monthDate = new Date(year, monthIndex, 1);
  const monthLabel = monthDate.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
  const monthKey = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  let activeDays = 0;
  let totalHabitCheckIns = 0;
  let stretchHits = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const dk = `${monthKey}-${String(d).padStart(2, "0")}`;
    const res = computeDayLevel(dk, habits, logsByDate);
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
    daysInMonth > 0 ? Math.round((activeDays / daysInMonth) * 100) : 0;

  return {
    monthLabel,
    monthKey,
    activeDays,
    daysInMonth,
    consistencyPct,
    totalHabitCheckIns,
    stretchHits,
    tasksCompleted,
  };
}
