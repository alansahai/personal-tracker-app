import { DayLog, Habit, PlannerTask } from "@/types/tracker";
import { toLocalDateKey, parseLocalDateKey } from "./dates";

export type ContributionLevel = 0 | 1 | 2 | 3 | 4;

/**
 * Computes a 0..4 contribution level for a given day based on active habits
 * and whether Minimum vs. Stretch targets were met.
 */
export function computeDayLevel(
  dateKey: string,
  habits: Habit[],
  logsByDate: Record<string, DayLog>
): {
  level: ContributionLevel;
  completedCount: number;
  stretchCount: number;
  totalActive: number;
} {
  const activeHabits = habits.filter((h) => !h.archived);
  if (activeHabits.length === 0) {
    return { level: 0, completedCount: 0, stretchCount: 0, totalActive: 0 };
  }

  const dayLog = logsByDate[dateKey];
  if (!dayLog) {
    return {
      level: 0,
      completedCount: 0,
      stretchCount: 0,
      totalActive: activeHabits.length,
    };
  }

  let completedCount = 0;
  let stretchCount = 0;

  for (const habit of activeHabits) {
    const entry = dayLog.entries?.[habit.id];
    if (!entry) continue;
    const metMin =
      habit.type === "boolean"
        ? entry.completed
        : entry.completed && entry.value >= habit.minTarget;
    if (metMin) {
      completedCount++;
      const stretch = Math.max(habit.stretchTarget || habit.minTarget, habit.minTarget);
      if (
        (habit.type === "boolean" && entry.completed) ||
        (habit.type !== "boolean" && entry.value >= stretch && stretch > habit.minTarget)
      ) {
        stretchCount++;
      }
    }
  }

  if (completedCount === 0) {
    return {
      level: 0,
      completedCount: 0,
      stretchCount: 0,
      totalActive: activeHabits.length,
    };
  }

  const ratio = completedCount / activeHabits.length;
  let level: ContributionLevel = 1;
  if (ratio >= 1 && stretchCount > 0) {
    level = 4; // All habits + at least one stretch target!
  } else if (ratio >= 1) {
    level = 3; // All habits met minimum
  } else if (ratio >= 0.5) {
    level = 2; // Half or more
  } else {
    level = 1; // At least 1 habit
  }

  // If all habits are boolean and all are completed, reward with level 4
  const hasQuantHabit = activeHabits.some((h) => h.type !== "boolean");
  if (!hasQuantHabit && ratio >= 1) {
    level = 4;
  }

  return {
    level,
    completedCount,
    stretchCount,
    totalActive: activeHabits.length,
  };
}

/**
 * Computes current & longest streak for a specific habit (or overall if habitId is omitted).
 */
export function computeStreaks(
  habits: Habit[],
  logsByDate: Record<string, DayLog>,
  habitId?: string
): { current: number; longest: number; totalDays: number } {
  const activeHabits = habitId
    ? habits.filter((h) => h.id === habitId)
    : habits.filter((h) => !h.archived);

  if (activeHabits.length === 0) {
    return { current: 0, longest: 0, totalDays: 0 };
  }

  const isDayDone = (dateKey: string): boolean => {
    const dayLog = logsByDate[dateKey];
    if (!dayLog) return false;
    if (habitId) {
      const h = activeHabits[0];
      const entry = dayLog.entries?.[h.id];
      if (!entry) return false;
      return h.type === "boolean"
        ? entry.completed
        : entry.completed && entry.value >= h.minTarget;
    }
    return activeHabits.some((h) => {
      const entry = dayLog.entries?.[h.id];
      if (!entry) return false;
      return h.type === "boolean"
        ? entry.completed
        : entry.completed && entry.value >= h.minTarget;
    });
  };

  const allDates = Object.keys(logsByDate).sort();
  let totalDays = 0;
  let longest = 0;
  let running = 0;
  let prevDate: Date | null = null;

  for (const dk of allDates) {
    if (!isDayDone(dk)) continue;
    totalDays++;
    const cur = parseLocalDateKey(dk);
    if (prevDate) {
      const diff = Math.round(
        (cur.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24)
      );
      running = diff === 1 ? running + 1 : 1;
    } else {
      running = 1;
    }
    if (running > longest) longest = running;
    prevDate = cur;
  }

  // Current streak: count backwards from today (or yesterday if today isn't logged yet)
  let current = 0;
  const cursor = new Date();
  const todayKey = toLocalDateKey(cursor);
  if (!isDayDone(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (isDayDone(toLocalDateKey(cursor))) {
    current++;
    cursor.setDate(cursor.getDate() - 1);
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
  logsByDate: Record<string, DayLog>,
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

  const tasksCompleted = tasks.filter(
    (t) => t.completed && t.completedAt && t.completedAt.startsWith(monthKey)
  ).length;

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
