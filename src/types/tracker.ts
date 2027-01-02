export const CURRENT_SCHEMA_VERSION = 2;

export const MAX_REST_DAYS_PER_MONTH = 2;

export type HabitType = "boolean" | "count" | "duration";

export type HabitSchedule =
  | { kind: "daily" }
  | { kind: "weekdays"; days: number[] } // 0 = Sun .. 6 = Sat
  | { kind: "weekly_count"; timesPerWeek: number }; // 1..7 per Mon-Sun week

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
  schedule?: HabitSchedule;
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

export interface RestDay {
  date: string; // YYYY-MM-DD local date
  reason: string;
  createdAt: string;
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

export type TaskRecurrence =
  | "none"
  | "daily"
  | "weekdays"
  | "weekly"
  | "monthly";

export interface TaskSubtask {
  id: string;
  title: string;
  done: boolean;
}

export type AppTabId =
  | "today"
  | "dashboard"
  | "habits"
  | "tasks"
  | "projects"
  | "meetings"
  | "expenses"
  | "diary"
  | "vault"
  | "goals"
  | "settings";

export type ProjectStatus = "planned" | "active" | "on_hold" | "completed";

export interface ProjectLink {
  id: string;
  label: string;
  url: string;
}

export interface ProjectProgressNote {
  id: string;
  date: string; // YYYY-MM-DD local date
  summary: string;
  blocker: string;
  createdAt: string;
}

export interface Project {
  id: string;
  schemaVersion: number;
  name: string;
  description: string;
  status: ProjectStatus;
  startDate: string; // YYYY-MM-DD local date
  deadline: string | null; // YYYY-MM-DD local date or null
  links: ProjectLink[];
  notes: ProjectProgressNote[];
  archived: boolean;
  archivedAt: string | null; // YYYY-MM-DD local date or null
  createdAt: string;
  updatedAt: string;
}

export interface PlannerTask {
  id: string;
  schemaVersion: number;
  title: string;
  description: string;
  priority: TaskPriority;
  tag: string;
  deadline: string; // YYYY-MM-DD or YYYY-MM-DDTHH:mm
  projectId?: string | null;
  isReminder?: boolean;
  reminderMinutesBefore?: number | null;
  syncToGoogleCalendar?: boolean;
  googleEventId?: string | null;
  googleCalendarId?: string | null;
  recurrence?: TaskRecurrence;
  snoozedUntil?: string | null; // YYYY-MM-DD local date or null
  subtasks?: TaskSubtask[];
  completed: boolean;
  completedAt: string | null;
  completedDate: string | null; // YYYY-MM-DD local date
  createdAt: string;
}

export type GoalPeriod = "annual" | "Q1" | "Q2" | "Q3" | "Q4";

export interface GoalMilestone {
  id: string;
  title: string;
  done: boolean;
  targetDate?: string | null;
}

export interface Goal {
  id: string;
  schemaVersion: number;
  title: string;
  description: string;
  year: number;
  period: GoalPeriod;
  targetDate: string; // YYYY-MM-DD
  linkedHabitIds: string[];
  linkedTaskIds: string[];
  linkedProjectIds?: string[];
  milestones: GoalMilestone[];
  completed: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyReview {
  weekKey: string; // YYYY-Www (e.g. 2027-W01)
  startKey: string; // YYYY-MM-DD (Monday)
  endKey: string; // YYYY-MM-DD (Sunday)
  highlight: string;
  noteForNextWeek: string;
  updatedAt: string;
}

export type JournalMood = "great" | "good" | "neutral" | "low" | "tough";

export interface DayNote {
  date: string; // YYYY-MM-DD (one entry per local date)
  mood: JournalMood | null;
  title?: string;
  note: string;
  tags?: string[];
  prompt?: string;
  updatedAt: string;
}

export type ExpensePaymentMethod = "upi" | "cash" | "card";

export type ExpenseRecurrenceFrequency = "daily" | "weekly" | "monthly";

export interface ExpenseCategory {
  id: string;
  name: string;
  budgetPaise: number | null;
}

export interface ExpenseSettings {
  schemaVersion: number;
  monthlyBudgetPaise: number | null;
  categories: ExpenseCategory[];
  updatedAt: string;
}

export interface Expense {
  id: string;
  schemaVersion: number;
  amountPaise: number;
  categoryId: string;
  paymentMethod: ExpensePaymentMethod;
  date: string; // YYYY-MM-DD local date
  note: string;
  recurringTemplateId?: string | null;
  occurrenceKey?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseRecurrence {
  id: string;
  schemaVersion: number;
  amountPaise: number;
  categoryId: string;
  paymentMethod: ExpensePaymentMethod;
  note: string;
  frequency: ExpenseRecurrenceFrequency;
  startDate: string; // YYYY-MM-DD local date
  lastGeneratedDate: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AchievementType =
  | "certificate"
  | "patent"
  | "hackathon"
  | "event"
  | "other";

export interface Achievement {
  id: string;
  schemaVersion: number;
  title: string;
  type: AchievementType;
  date: string; // YYYY-MM-DD local date
  issuer: string;
  description: string;
  tags: string[];
  links: ProjectLink[];
  createdAt: string;
  updatedAt: string;
}

export type CalendarEventStatus = "confirmed" | "tentative";

export interface CalendarEvent {
  id: string;
  schemaVersion: number;
  googleEventId: string;
  calendarId: string;
  calendarName: string;
  title: string;
  description: string;
  location: string;
  allDay: boolean;
  startDate: string; // YYYY-MM-DD inclusive
  endDate: string; // YYYY-MM-DD inclusive
  startDateTime: string | null;
  endDateTime: string | null;
  isBirthday: boolean;
  isHoliday?: boolean;
  isFromGmail?: boolean;
  eventType?: string;
  reminderMinutes?: number | null;
  status: CalendarEventStatus;
  htmlLink: string | null;
  updatedAt: string;
}

export interface GoogleCalendarStatus {
  schemaVersion: number;
  connected: boolean;
  canWrite?: boolean;
  email: string | null;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  watchExpiresAt: string | null;
  calendarCount: number;
  webhookActive: boolean;
  updatedAt: string;
}

export interface MeetingCategory {
  id: string;
  name: string;
}

export interface MeetingSettings {
  schemaVersion: number;
  categories: MeetingCategory[];
  updatedAt: string;
}

export interface MeetingActionItem {
  id: string;
  text: string;
  assignee: string;
  dueDate: string | null; // YYYY-MM-DD local date or null
  completed: boolean;
  linkedTaskId: string | null;
}

export interface MeetingNote {
  id: string;
  schemaVersion: number;
  title: string;
  categoryId: string;
  groupName: string;
  date: string; // YYYY-MM-DD local date
  startTime: string | null; // HH:MM or null
  endTime: string | null; // HH:MM or null
  location: string;
  attendees: string[];
  agenda: string;
  minutes: string;
  decisions: string[];
  actionItems: MeetingActionItem[];
  tags: string[];
  projectId: string | null;
  goalId: string | null;
  calendarEventId: string | null;
  archived: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
