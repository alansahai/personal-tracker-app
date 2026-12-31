export const CURRENT_SCHEMA_VERSION = 2;

export type HabitType = "boolean" | "count" | "duration";

export type HeatmapThemeId = "github-green" | "ocean-blue" | "amber-fire";

export type ColorMode = "dark" | "light" | "system";

export interface YearGoalMeta {
  motto: string;
  focusLabel: string;
}

export interface UserProfile {
  schemaVersion: number;
  displayName: string;
  handle: string;
  motto: string;
  heatmapTheme: HeatmapThemeId;
  colorMode: ColorMode;
  targetYear: number;
  yearSettings?: Record<string, YearGoalMeta>;
  createdAt: string;
  lastMigratedAt?: string;
}

export interface YearSummary {
  year: number;
  totalCheckIns: number;
  activeDays: number;
  stretchHits: number;
  habitDaysCompleted: Record<string, number>;
  habitTotalValues: Record<string, number>;
  updatedAt: string;
}

export interface Habit {
  id: string;
  schemaVersion: number;
  title: string;
  description: string;
  type: HabitType;
  unit: string;
  minTarget: number;
  stretchTarget: number;
  startDate: string; // YYYY-MM-DD local date
  pinned: boolean;
  archived: boolean;
  archivedAt: string | null; // YYYY-MM-DD local date or null
  createdAt: string;
  updatedAt: string;
}

/**
 * V2 per-habit-per-day document stored at:
 * users/{uid}/habitLogs/{YYYY-MM-DD}__{habitId}
 *
 * Completion is NEVER stored as a separate mutable boolean;
 * it is derived purely from `value` and `minTargetSnapshot`.
 */
export interface HabitLog {
  id: string; // `${date}__${habitId}`
  schemaVersion: 2;
  habitId: string;
  date: string; // YYYY-MM-DD local date
  habitType: HabitType;
  value: number;
  minTargetSnapshot: number;
  stretchTargetSnapshot: number;
  note: string;
  updatedAt: string;
}

/** Legacy V1 nested entry shape in users/{uid}/logs/{YYYY-MM-DD} */
export interface LegacyHabitLogEntry {
  completed: boolean;
  value: number;
  note?: string;
  updatedAt: string;
}

/** Legacy V1 day document in users/{uid}/logs/{YYYY-MM-DD} */
export interface LegacyDayLog {
  date: string;
  entries: Record<string, LegacyHabitLogEntry>;
  updatedAt: string;
}

export type TaskPriority = "high" | "medium" | "low";

export interface PlannerTask {
  id: string;
  schemaVersion: number;
  title: string;
  description: string;
  priority: TaskPriority;
  tag: string;
  deadline: string; // YYYY-MM-DD or YYYY-MM-DDTHH:mm
  completed: boolean;
  completedAt: string | null;
  completedDate: string | null; // YYYY-MM-DD local date
  createdAt: string;
}
