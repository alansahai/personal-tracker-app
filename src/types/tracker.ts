export type HabitType = "boolean" | "count" | "duration";

export type HeatmapThemeId = "github-green" | "ocean-blue" | "amber-fire";

export type ColorMode = "dark" | "light" | "system";

export interface UserProfile {
  displayName: string;
  handle: string;
  motto: string;
  heatmapTheme: HeatmapThemeId;
  colorMode: ColorMode;
  targetYear: number;
  createdAt: string;
}

export interface Habit {
  id: string;
  title: string;
  description: string;
  type: HabitType;
  unit: string;
  minTarget: number;
  stretchTarget: number;
  pinned: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HabitLogEntry {
  completed: boolean;
  value: number;
  note?: string;
  updatedAt: string;
}

export interface DayLog {
  date: string; // YYYY-MM-DD in local time
  entries: Record<string, HabitLogEntry>;
  updatedAt: string;
}

export type TaskPriority = "high" | "medium" | "low";

export interface PlannerTask {
  id: string;
  title: string;
  description: string;
  priority: TaskPriority;
  tag: string;
  deadline: string; // YYYY-MM-DD or YYYY-MM-DDTHH:mm
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
}
