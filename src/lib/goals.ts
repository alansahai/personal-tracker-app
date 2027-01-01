import { Goal, GoalPeriod, Habit, PlannerTask, Project } from "@/types/tracker";
import {
  addCalendarDays,
  diffCalendarDays,
  getDayOfWeek,
  getIsoWeekBounds,
  toLocalDateKey,
} from "./dates";
import {
  deriveHabitLogStatus,
  HabitLogsByDate,
  isHabitActiveOnDate,
  RestDaysByDate,
} from "./scoring";

export type GoalHealthStatus = "completed" | "on_track" | "behind" | "upcoming";

export interface GoalProgressResult {
  progressPercent: number;
  expectedPercent: number;
  status: GoalHealthStatus;
  statusLabel: string;
  statusDetail: string;
  milestonesDone: number;
  milestonesTotal: number;
  tasksDone: number;
  tasksTotal: number;
  projectsDone: number;
  projectsTotal: number;
  habitScorePercent: number | null;
  habitCompletedUnits: number;
  habitExpectedUnits: number;
  periodStartKey: string;
  periodEndKey: string;
}

export function getGoalPeriodBounds(
  year: number,
  period: GoalPeriod
): { startKey: string; endKey: string } {
  switch (period) {
    case "Q1":
      return { startKey: `${year}-01-01`, endKey: `${year}-03-31` };
    case "Q2":
      return { startKey: `${year}-04-01`, endKey: `${year}-06-30` };
    case "Q3":
      return { startKey: `${year}-07-01`, endKey: `${year}-09-30` };
    case "Q4":
      return { startKey: `${year}-10-01`, endKey: `${year}-12-31` };
    case "annual":
    default:
      return { startKey: `${year}-01-01`, endKey: `${year}-12-31` };
  }
}

export function getDefaultGoalTargetDate(year: number, period: GoalPeriod): string {
  return getGoalPeriodBounds(year, period).endKey;
}

function clampDateKey(key: string, minKey: string, maxKey: string): string {
  if (key < minKey) return minKey;
  if (key > maxKey) return maxKey;
  return key;
}

function evaluateLinkedHabitRatio(
  habit: Habit,
  startKey: string,
  evalEndKey: string,
  logsByDate: HabitLogsByDate,
  restDaysByDate: RestDaysByDate
): { completedUnits: number; expectedUnits: number } {
  const effectiveStart =
    habit.startDate > startKey ? habit.startDate : startKey;
  if (effectiveStart > evalEndKey) {
    return { completedUnits: 0, expectedUnits: 0 };
  }

  const schedule = habit.schedule || { kind: "daily" };

  if (schedule.kind === "weekly_count") {
    let completedUnits = 0;
    let expectedUnits = 0;
    let cursor = getIsoWeekBounds(effectiveStart).startKey;

    while (cursor <= evalEndKey) {
      const weekBounds = getIsoWeekBounds(cursor);
      let activeDaysInWeek = 0;
      let doneInWeek = 0;

      let day = weekBounds.startKey;
      while (day <= weekBounds.endKey) {
        if (day >= effectiveStart && day <= evalEndKey && isHabitActiveOnDate(habit, day)) {
          if (!restDaysByDate[day]) {
            activeDaysInWeek++;
          }
          const log = logsByDate[day]?.[habit.id];
          if (log && deriveHabitLogStatus(log).completed) {
            doneInWeek++;
          }
        }
        day = addCalendarDays(day, 1);
      }

      if (activeDaysInWeek > 0) {
        const weekTarget = Math.min(schedule.timesPerWeek, activeDaysInWeek);
        expectedUnits += weekTarget;
        completedUnits += Math.min(doneInWeek, weekTarget);
      }
      cursor = addCalendarDays(weekBounds.endKey, 1);
    }

    return { completedUnits, expectedUnits };
  }

  let completedUnits = 0;
  let expectedUnits = 0;
  let cursor = effectiveStart;

  while (cursor <= evalEndKey) {
    if (isHabitActiveOnDate(habit, cursor)) {
      const scheduledDay =
        schedule.kind === "daily" ||
        schedule.days.includes(getDayOfWeek(cursor));

      if (scheduledDay && !restDaysByDate[cursor]) {
        expectedUnits++;
        const log = logsByDate[cursor]?.[habit.id];
        if (log && deriveHabitLogStatus(log).completed) {
          completedUnits++;
        }
      }
    }
    cursor = addCalendarDays(cursor, 1);
  }

  return { completedUnits, expectedUnits };
}

/**
 * Pure computation of goal progress and whether the user is on track or behind.
 * Combines milestones, linked tasks, and linked habit consistency over elapsed days.
 */
export function computeGoalProgress(
  goal: Goal,
  habits: Habit[],
  tasks: PlannerTask[],
  logsByDate: HabitLogsByDate,
  restDaysByDate: RestDaysByDate = {},
  todayKey: string = toLocalDateKey(new Date()),
  projects: Project[] = []
): GoalProgressResult {
  const { startKey, endKey } = getGoalPeriodBounds(goal.year, goal.period);
  const effectiveEndKey = clampDateKey(goal.targetDate || endKey, startKey, endKey);

  // Milestones
  const milestonesTotal = goal.milestones.length;
  const milestonesDone = goal.milestones.filter((m) => m.done).length;

  // Linked tasks (only count non-missing task IDs so deleted tasks don't permanently stall progress)
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const linkedTasks = goal.linkedTaskIds
    .map((id) => taskMap.get(id))
    .filter((t): t is PlannerTask => Boolean(t));
  const tasksTotal = linkedTasks.length;
  const tasksDone = linkedTasks.filter((t) => t.completed).length;

  // Linked projects
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const linkedProjects = (goal.linkedProjectIds || [])
    .map((id) => projectMap.get(id))
    .filter((p): p is Project => Boolean(p));
  const projectsTotal = linkedProjects.length;
  const projectsDone = linkedProjects.filter((p) => p.status === "completed").length;
  const projectRatios = linkedProjects.map((p) => {
    if (p.status === "completed") return 1;
    const pTasks = tasks.filter((t) => t.projectId === p.id);
    if (pTasks.length === 0) return 0;
    return pTasks.filter((t) => t.completed).length / pTasks.length;
  });

  // Linked habits evaluated up to today (clamped inside period)
  const habitMap = new Map(habits.map((h) => [h.id, h]));
  const linkedHabits = goal.linkedHabitIds
    .map((id) => habitMap.get(id))
    .filter((h): h is Habit => Boolean(h));

  const evalEndKey = todayKey < effectiveEndKey ? todayKey : effectiveEndKey;
  let habitCompletedUnits = 0;
  let habitExpectedUnits = 0;

  if (linkedHabits.length > 0 && evalEndKey >= startKey) {
    for (const h of linkedHabits) {
      const res = evaluateLinkedHabitRatio(
        h,
        startKey,
        evalEndKey,
        logsByDate,
        restDaysByDate
      );
      habitCompletedUnits += res.completedUnits;
      habitExpectedUnits += res.expectedUnits;
    }
  }

  const habitScorePercent =
    linkedHabits.length > 0
      ? habitExpectedUnits > 0
        ? Math.round((habitCompletedUnits / habitExpectedUnits) * 100)
        : 0
      : null;

  // Aggregate populated progress ratios
  const ratios: number[] = [];
  if (milestonesTotal > 0) {
    ratios.push(milestonesDone / milestonesTotal);
  }
  if (tasksTotal > 0) {
    ratios.push(tasksDone / tasksTotal);
  }
  if (projectsTotal > 0) {
    ratios.push(
      projectRatios.reduce((sum, r) => sum + r, 0) / projectsTotal
    );
  }
  if (linkedHabits.length > 0 && habitExpectedUnits > 0) {
    ratios.push(habitCompletedUnits / habitExpectedUnits);
  }

  const rawProgress =
    goal.completed
      ? 100
      : ratios.length > 0
      ? Math.round((ratios.reduce((sum, r) => sum + r, 0) / ratios.length) * 100)
      : 0;
  const progressPercent = Math.max(0, Math.min(100, rawProgress));

  const totalPeriodDays = Math.max(1, diffCalendarDays(startKey, effectiveEndKey) + 1);
  let expectedPercent = 0;
  if (todayKey >= effectiveEndKey) {
    expectedPercent = 100;
  } else if (todayKey >= startKey) {
    const elapsedDays = diffCalendarDays(startKey, todayKey) + 1;
    expectedPercent = Math.max(
      0,
      Math.min(100, Math.round((elapsedDays / totalPeriodDays) * 100))
    );
  }

  let status: GoalHealthStatus;
  let statusLabel: string;
  let statusDetail: string;

  if (
    goal.completed ||
    (ratios.length > 0 &&
      progressPercent >= 100 &&
      milestonesTotal + tasksTotal + projectsTotal > 0)
  ) {
    status = "completed";
    statusLabel = "Completed";
    statusDetail = "All linked milestones and deliverables met";
  } else if (todayKey < startKey) {
    const daysUntil = diffCalendarDays(todayKey, startKey);
    status = "upcoming";
    statusLabel = "Upcoming";
    statusDetail = `Starts in ${daysUntil}d (${startKey})`;
  } else if (todayKey > effectiveEndKey) {
    status = "behind";
    statusLabel = "Behind";
    statusDetail = `Past target ${effectiveEndKey} at ${progressPercent}%`;
  } else {
    const onlyHabits =
      milestonesTotal === 0 &&
      tasksTotal === 0 &&
      projectsTotal === 0 &&
      linkedHabits.length > 0;
    if (onlyHabits) {
      if (habitExpectedUnits === 0 || progressPercent >= 70) {
        status = "on_track";
        statusLabel = "On track";
        statusDetail =
          habitExpectedUnits === 0
            ? "Waiting for first scheduled habit check-in"
            : `${habitCompletedUnits}/${habitExpectedUnits} due habit days met (${progressPercent}%)`;
      } else {
        status = "behind";
        statusLabel = "Behind";
        statusDetail = `${habitCompletedUnits}/${habitExpectedUnits} due habit days met (target >= 70%)`;
      }
    } else if (progressPercent + 10 >= expectedPercent) {
      status = "on_track";
      statusLabel = "On track";
      statusDetail = `${progressPercent}% done vs ${expectedPercent}% time elapsed`;
    } else {
      status = "behind";
      statusLabel = "Behind";
      statusDetail = `${progressPercent}% done vs ${expectedPercent}% time elapsed`;
    }
  }

  return {
    progressPercent,
    expectedPercent,
    status,
    statusLabel,
    statusDetail,
    milestonesDone,
    milestonesTotal,
    tasksDone,
    tasksTotal,
    projectsDone,
    projectsTotal,
    habitScorePercent,
    habitCompletedUnits,
    habitExpectedUnits,
    periodStartKey: startKey,
    periodEndKey: effectiveEndKey,
  };
}
