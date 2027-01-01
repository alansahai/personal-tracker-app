import { Habit, PlannerTask } from "@/types/tracker";
import {
  addCalendarDays,
  getDayOfWeek,
  getIsoWeekBounds,
  toLocalDateKey,
} from "./dates";
import {
  deriveHabitLogStatus,
  HabitLogsByDate,
  isHabitDueOnDate,
  RestDaysByDate,
} from "./scoring";

export interface WeekdayStat {
  dayIndex: number; // 1=Mon..6=Sat, 0=Sun
  shortLabel: string;
  fullLabel: string;
  completedUnits: number;
  dueUnits: number;
  ratePercent: number;
}

export interface WeekPerformanceSnapshot {
  weekKey: string;
  startKey: string;
  endKey: string;
  completedUnits: number;
  dueUnits: number;
  completionPercent: number;
  tasksCompleted: number;
  restDaysUsed: number;
}

export interface StreakBreakEvent {
  dateKey: string;
  weekdayLabel: string;
  missedHabits: { id: string; title: string }[];
}

export interface HabitBottleneck {
  habitId: string;
  title: string;
  completedUnits: number;
  dueUnits: number;
  missedUnits: number;
  consistencyPercent: number;
}

export interface WeeklyInsightsReport {
  currentWeek: WeekPerformanceSnapshot;
  previousWeek: WeekPerformanceSnapshot;
  trendDeltaPercent: number | null;
  trendDirection: "up" | "down" | "flat" | "none";
  weekdayStats: WeekdayStat[];
  bestWeekday: WeekdayStat | null;
  weakestWeekday: WeekdayStat | null;
  recentStreakBreaks: StreakBreakEvent[];
  bottlenecks: HabitBottleneck[];
  summaryText: string;
}

const WEEKDAY_ORDER: {
  dayIndex: number;
  shortLabel: string;
  fullLabel: string;
}[] = [
  { dayIndex: 1, shortLabel: "Mon", fullLabel: "Monday" },
  { dayIndex: 2, shortLabel: "Tue", fullLabel: "Tuesday" },
  { dayIndex: 3, shortLabel: "Wed", fullLabel: "Wednesday" },
  { dayIndex: 4, shortLabel: "Thu", fullLabel: "Thursday" },
  { dayIndex: 5, shortLabel: "Fri", fullLabel: "Friday" },
  { dayIndex: 6, shortLabel: "Sat", fullLabel: "Saturday" },
  { dayIndex: 0, shortLabel: "Sun", fullLabel: "Sunday" },
];

/**
 * Returns the ISO-8601 week key (`YYYY-Www`) for a local `YYYY-MM-DD` date key.
 */
export function getWeekKeyFromDate(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const isoDay = utc.getUTCDay() || 7; // 1=Mon..7=Sun
  utc.setUTCDate(utc.getUTCDate() + 4 - isoDay); // shift to Thursday of same ISO week
  const isoYear = utc.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(
    ((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  return `${isoYear}-W${String(weekNo).padStart(2, "0")}`;
}

function scoreDateWindow(
  startKey: string,
  evalEndKey: string,
  fullEndKey: string,
  habits: Habit[],
  logsByDate: HabitLogsByDate,
  restDaysByDate: RestDaysByDate,
  tasks: PlannerTask[]
): WeekPerformanceSnapshot {
  const weekKey = getWeekKeyFromDate(startKey);
  let completedUnits = 0;
  let dueUnits = 0;
  let restDaysUsed = 0;

  let cursor = startKey;
  while (cursor <= evalEndKey) {
    const isRest = Boolean(restDaysByDate[cursor]);
    if (isRest) {
      restDaysUsed++;
    } else {
      for (const h of habits) {
        if (!isHabitDueOnDate(h, cursor, logsByDate)) continue;
        dueUnits++;
        const log = logsByDate[cursor]?.[h.id];
        if (log && deriveHabitLogStatus(log).completed) {
          completedUnits++;
        }
      }
    }
    cursor = addCalendarDays(cursor, 1);
  }

  const tasksCompleted = tasks.filter(
    (t) =>
      t.completed &&
      t.completedDate !== null &&
      t.completedDate >= startKey &&
      t.completedDate <= fullEndKey
  ).length;

  return {
    weekKey,
    startKey,
    endKey: fullEndKey,
    completedUnits,
    dueUnits,
    completionPercent:
      dueUnits > 0 ? Math.round((completedUnits / dueUnits) * 100) : 0,
    tasksCompleted,
    restDaysUsed,
  };
}

/**
 * Pure deterministic analytics calculated strictly from the user's local logs and tasks.
 */
export function computeWeeklyInsights(params: {
  habits: Habit[];
  logsByDate: HabitLogsByDate;
  restDaysByDate?: RestDaysByDate;
  tasks: PlannerTask[];
  todayKey?: string;
  windowWeeks?: number;
}): WeeklyInsightsReport {
  const todayKey = params.todayKey || toLocalDateKey(new Date());
  const restDaysByDate = params.restDaysByDate || {};
  const windowWeeks = Math.max(2, params.windowWeeks ?? 8);

  const curBounds = getIsoWeekBounds(todayKey);
  const prevRef = addCalendarDays(curBounds.startKey, -1);
  const prevBounds = getIsoWeekBounds(prevRef);

  const curEvalEnd = todayKey < curBounds.endKey ? todayKey : curBounds.endKey;
  const currentWeek = scoreDateWindow(
    curBounds.startKey,
    curEvalEnd,
    curBounds.endKey,
    params.habits,
    params.logsByDate,
    restDaysByDate,
    params.tasks
  );
  const previousWeek = scoreDateWindow(
    prevBounds.startKey,
    prevBounds.endKey,
    prevBounds.endKey,
    params.habits,
    params.logsByDate,
    restDaysByDate,
    params.tasks
  );

  let trendDeltaPercent: number | null = null;
  let trendDirection: WeeklyInsightsReport["trendDirection"] = "none";
  if (currentWeek.dueUnits > 0 && previousWeek.dueUnits > 0) {
    trendDeltaPercent =
      currentWeek.completionPercent - previousWeek.completionPercent;
    if (trendDeltaPercent >= 3) trendDirection = "up";
    else if (trendDeltaPercent <= -3) trendDirection = "down";
    else trendDirection = "flat";
  }

  // Consistency by weekday over rolling windowWeeks ending today
  const weekdayMap = new Map<number, { completed: number; due: number }>();
  for (const w of WEEKDAY_ORDER) {
    weekdayMap.set(w.dayIndex, { completed: 0, due: 0 });
  }

  const windowStart = addCalendarDays(todayKey, -(windowWeeks * 7 - 1));
  const bottleneckMap = new Map<
    string,
    { title: string; completed: number; due: number }
  >();
  for (const h of params.habits) {
    bottleneckMap.set(h.id, { title: h.title, completed: 0, due: 0 });
  }

  const streakBreakWindowStart = addCalendarDays(todayKey, -13);
  const recentStreakBreaks: StreakBreakEvent[] = [];

  let cursor = windowStart;
  while (cursor <= todayKey) {
    const isRest = Boolean(restDaysByDate[cursor]);
    if (!isRest) {
      const dow = getDayOfWeek(cursor);
      const dayStat = weekdayMap.get(dow);
      const missedOnDay: { id: string; title: string }[] = [];

      for (const h of params.habits) {
        if (!isHabitDueOnDate(h, cursor, params.logsByDate)) continue;
        const log = params.logsByDate[cursor]?.[h.id];
        const done = Boolean(log && deriveHabitLogStatus(log).completed);

        if (dayStat) {
          dayStat.due++;
          if (done) dayStat.completed++;
        }

        // Last 28 days for habit bottleneck focus
        if (cursor >= addCalendarDays(todayKey, -27)) {
          const hb = bottleneckMap.get(h.id);
          if (hb) {
            hb.due++;
            if (done) hb.completed++;
          }
        }

        if (!done && cursor >= streakBreakWindowStart && cursor < todayKey) {
          missedOnDay.push({ id: h.id, title: h.title });
        }
      }

      if (missedOnDay.length > 0) {
        const meta = WEEKDAY_ORDER.find((w) => w.dayIndex === dow);
        recentStreakBreaks.push({
          dateKey: cursor,
          weekdayLabel: meta?.shortLabel || "",
          missedHabits: missedOnDay,
        });
      }
    }
    cursor = addCalendarDays(cursor, 1);
  }

  recentStreakBreaks.sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  const weekdayStats: WeekdayStat[] = WEEKDAY_ORDER.map((w) => {
    const entry = weekdayMap.get(w.dayIndex) || { completed: 0, due: 0 };
    return {
      dayIndex: w.dayIndex,
      shortLabel: w.shortLabel,
      fullLabel: w.fullLabel,
      completedUnits: entry.completed,
      dueUnits: entry.due,
      ratePercent:
        entry.due > 0 ? Math.round((entry.completed / entry.due) * 100) : 0,
    };
  });

  const populatedDays = weekdayStats.filter((w) => w.dueUnits > 0);
  const bestWeekday =
    populatedDays.length > 0
      ? populatedDays.reduce((best, cur) =>
          cur.ratePercent > best.ratePercent ? cur : best
        )
      : null;
  const weakestWeekday =
    populatedDays.length > 1
      ? populatedDays.reduce((worst, cur) =>
          cur.ratePercent < worst.ratePercent ? cur : worst
        )
      : null;

  const bottlenecks: HabitBottleneck[] = Array.from(bottleneckMap.entries())
    .filter(([, val]) => val.due > 0 && val.completed < val.due)
    .map(([habitId, val]) => ({
      habitId,
      title: val.title,
      completedUnits: val.completed,
      dueUnits: val.due,
      missedUnits: val.due - val.completed,
      consistencyPercent: Math.round((val.completed / val.due) * 100),
    }))
    .sort((a, b) => b.missedUnits - a.missedUnits)
    .slice(0, 3);

  const summaryParts: string[] = [];
  if (currentWeek.dueUnits === 0) {
    summaryParts.push(
      "Log scheduled habits this week to unlock weekly trend insights."
    );
  } else {
    summaryParts.push(
      `This week (${currentWeek.weekKey}): ${currentWeek.completionPercent}% habit consistency (${currentWeek.completedUnits}/${currentWeek.dueUnits}).`
    );
  }
  if (trendDeltaPercent !== null) {
    const sign = trendDeltaPercent > 0 ? "+" : "";
    summaryParts.push(
      `Week-over-week trend is ${sign}${trendDeltaPercent}% vs ${previousWeek.weekKey}.`
    );
  }
  if (
    bestWeekday &&
    weakestWeekday &&
    bestWeekday.dayIndex !== weakestWeekday.dayIndex
  ) {
    summaryParts.push(
      `Strongest on ${bestWeekday.fullLabel}s (${bestWeekday.ratePercent}%); ${weakestWeekday.fullLabel}s dip to ${weakestWeekday.ratePercent}%.`
    );
  }
  if (bottlenecks.length > 0) {
    summaryParts.push(
      `Top focus habit: "${bottlenecks[0].title}" (${bottlenecks[0].missedUnits} missed in 28d).`
    );
  }

  return {
    currentWeek,
    previousWeek,
    trendDeltaPercent,
    trendDirection,
    weekdayStats,
    bestWeekday,
    weakestWeekday,
    recentStreakBreaks: recentStreakBreaks.slice(0, 6),
    bottlenecks,
    summaryText: summaryParts.join(" "),
  };
}
