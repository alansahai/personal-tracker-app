import { z } from "zod";
import {
  Achievement,
  AchievementType,
  CURRENT_SCHEMA_VERSION,
  CalendarEvent,
  CalendarEventStatus,
  DayNote,
  Expense,
  ExpenseCategory,
  ExpensePaymentMethod,
  ExpenseRecurrence,
  ExpenseRecurrenceFrequency,
  ExpenseSettings,
  Goal,
  GoalMilestone,
  GoalPeriod,
  GoogleCalendarStatus,
  Habit,
  HabitLog,
  HabitSchedule,
  LegacyDayLog,
  MeetingActionItem,
  MeetingCategory,
  MeetingNote,
  MeetingSettings,
  PlannerTask,
  Project,
  ProjectLink,
  ProjectProgressNote,
  ProjectStatus,
  RestDay,
  TaskRecurrence,
  TaskSubtask,
  UserProfile,
  WeeklyReview,
  YearGoalMeta,
  YearSummary,
} from "@/types/tracker";
import { isValidDateKey, toLocalDateKey } from "@/lib/dates";
import { DEFAULT_EXPENSE_CATEGORIES } from "@/lib/expenses";
import { DEFAULT_MEETING_CATEGORIES } from "@/lib/meetings";

export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
  .refine(isValidDateKey, "Invalid calendar date");

export const habitTypeSchema = z.enum(["boolean", "count", "duration"]);
export const heatmapThemeSchema = z.enum([
  "github-green",
  "ocean-blue",
  "amber-fire",
]);
export const colorModeSchema = z.enum(["dark", "light", "system"]);
export const prioritySchema = z.enum(["high", "medium", "low"]);
export const recurrenceSchema = z.enum([
  "none",
  "daily",
  "weekdays",
  "weekly",
  "monthly",
]);

export const habitScheduleSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("daily") }),
  z.object({
    kind: z.literal("weekdays"),
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  }),
  z.object({
    kind: z.literal("weekly_count"),
    timesPerWeek: z.number().int().min(1).max(7),
  }),
]);

export const taskSubtaskSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(160),
  done: z.boolean(),
});

export const restDaySchema = z.object({
  date: dateKeySchema,
  reason: z.string().max(200).default(""),
  createdAt: z.string().min(10).max(64),
});

export const yearGoalMetaSchema = z.object({
  motto: z.string().max(300).default(""),
  focusLabel: z.string().max(60).default(""),
});

export const yearSummarySchema = z.object({
  year: z.number().int().min(2020).max(2100),
  totalCheckIns: z.number().int().min(0),
  activeDays: z.number().int().min(0).max(366),
  stretchHits: z.number().int().min(0),
  habitDaysCompleted: z.record(z.string(), z.number().int().min(0)).default({}),
  habitTotalValues: z.record(z.string(), z.number().min(0)).default({}),
  updatedAt: z.string().min(10).max(64),
});

export const userProfileSchema = z.object({
  schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION).default(1),
  displayName: z.string().trim().min(1).max(80),
  handle: z.string().trim().min(1).max(50),
  motto: z.string().max(300).default(""),
  heatmapTheme: heatmapThemeSchema.default("github-green"),
  colorMode: colorModeSchema.default("dark"),
  targetYear: z
    .number()
    .int()
    .min(2020)
    .max(2100)
    .default(new Date().getFullYear()),
  yearSettings: z.record(z.string(), yearGoalMetaSchema).optional(),
  createdAt: z.string().min(10).max(64),
  lastMigratedAt: z.string().min(10).max(64).optional(),
});

export const habitSchema = z
  .object({
    id: z.string().min(1).max(128),
    schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION).default(1),
    title: z.string().trim().min(1).max(120),
    description: z.string().max(500).default(""),
    type: habitTypeSchema,
    unit: z.string().trim().min(1).max(30),
    minTarget: z.number().min(1).max(100000),
    stretchTarget: z.number().min(1).max(100000),
    startDate: dateKeySchema,
    schedule: habitScheduleSchema.optional(),
    pinned: z.boolean().default(false),
    archived: z.boolean().default(false),
    archivedAt: dateKeySchema.nullable().default(null),
    createdAt: z.string().min(10).max(64),
    updatedAt: z.string().min(10).max(64),
  })
  .refine((h) => h.stretchTarget >= h.minTarget, {
    message: "stretchTarget must be >= minTarget",
    path: ["stretchTarget"],
  });

export const habitLogSchema = z
  .object({
    id: z.string().min(12).max(140),
    schemaVersion: z.literal(2),
    habitId: z.string().min(1).max(128),
    date: dateKeySchema,
    habitType: habitTypeSchema,
    value: z.number().min(0).max(100000),
    minTargetSnapshot: z.number().min(1).max(100000),
    stretchTargetSnapshot: z.number().min(1).max(100000),
    note: z.string().max(1000).default(""),
    updatedAt: z.string().min(10).max(64),
  })
  .refine((l) => l.id === `${l.date}__${l.habitId}`, {
    message: "id must equal `${date}__${habitId}`",
    path: ["id"],
  })
  .refine((l) => l.stretchTargetSnapshot >= l.minTargetSnapshot, {
    message: "stretchTargetSnapshot must be >= minTargetSnapshot",
    path: ["stretchTargetSnapshot"],
  });

export const plannerTaskSchema = z.object({
  id: z.string().min(1).max(128),
  schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION).default(1),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).default(""),
  priority: prioritySchema.default("medium"),
  tag: z.string().trim().min(1).max(50).default("Personal"),
  deadline: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/, "Invalid deadline format"),
  projectId: z.string().min(1).max(128).nullable().optional(),
  isReminder: z.boolean().optional(),
  reminderMinutesBefore: z.number().int().min(0).max(10080).nullable().optional(),
  syncToGoogleCalendar: z.boolean().optional(),
  googleEventId: z.string().min(1).max(200).nullable().optional(),
  googleCalendarId: z.string().min(1).max(200).nullable().optional(),
  recurrence: recurrenceSchema.optional(),
  snoozedUntil: dateKeySchema.nullable().optional(),
  subtasks: z.array(taskSubtaskSchema).max(20).optional(),
  completed: z.boolean().default(false),
  completedAt: z.string().min(10).max(64).nullable().default(null),
  completedDate: dateKeySchema.nullable().default(null),
  createdAt: z.string().min(10).max(64),
});

export const legacyHabitEntrySchema = z.object({
  completed: z.boolean(),
  value: z.number().min(0).max(100000),
  note: z.string().max(1000).optional(),
  updatedAt: z.string().min(10).max(64).optional(),
});

export const legacyDayLogSchema = z.object({
  id: z.string().optional(),
  date: dateKeySchema.optional(),
  entries: z.record(z.string(), legacyHabitEntrySchema).default({}),
  updatedAt: z.string().min(10).max(64).optional(),
});

export const backupFileSchema = z.object({
  exportedAt: z.string().min(10).max(64),
  schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION),
  projectId: z.string().min(1),
  uid: z.string().min(1),
  email: z.string().email(),
  profile: userProfileSchema.partial().nullable().optional(),
  habits: z.array(z.record(z.string(), z.unknown())).default([]),
  habitLogs: z.array(z.record(z.string(), z.unknown())).optional(),
  logs: z.array(z.record(z.string(), z.unknown())).optional(),
  tasks: z.array(z.record(z.string(), z.unknown())).default([]),
  projects: z.array(z.record(z.string(), z.unknown())).optional(),
  expenses: z.array(z.record(z.string(), z.unknown())).optional(),
  expenseRecurrences: z.array(z.record(z.string(), z.unknown())).optional(),
  expenseSettings: z.record(z.string(), z.unknown()).nullable().optional(),
  achievements: z.array(z.record(z.string(), z.unknown())).optional(),
  meetings: z.array(z.record(z.string(), z.unknown())).optional(),
  meetingSettings: z.record(z.string(), z.unknown()).nullable().optional(),
  calendarEvents: z.array(z.record(z.string(), z.unknown())).optional(),
  restDays: z.array(z.record(z.string(), z.unknown())).optional(),
  yearSummaries: z.array(z.record(z.string(), z.unknown())).optional(),
  goals: z.array(z.record(z.string(), z.unknown())).optional(),
  weeklyReviews: z.array(z.record(z.string(), z.unknown())).optional(),
  dayNotes: z.array(z.record(z.string(), z.unknown())).optional(),
});

export type BackupFileData = z.infer<typeof backupFileSchema>;

export function isoToLocalDateKey(iso: unknown, fallbackKey: string): string {
  if (typeof iso === "string" && iso.length >= 10) {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) {
      return toLocalDateKey(parsed);
    }
  }
  return fallbackKey;
}

export function normalizeProfile(
  raw: Record<string, unknown>,
  defaults: UserProfile
): UserProfile {
  const yearSettings: Record<string, YearGoalMeta> = {};
  if (
    raw.yearSettings &&
    typeof raw.yearSettings === "object" &&
    !Array.isArray(raw.yearSettings)
  ) {
    for (const [yKey, val] of Object.entries(
      raw.yearSettings as Record<string, unknown>
    )) {
      if (!/^\d{4}$/.test(yKey)) continue;
      const parsed = yearGoalMetaSchema.safeParse(val);
      if (parsed.success) {
        yearSettings[yKey] = parsed.data;
      }
    }
  }

  return {
    schemaVersion:
      typeof raw.schemaVersion === "number" ? raw.schemaVersion : 1,
    displayName:
      typeof raw.displayName === "string" && raw.displayName.trim()
        ? raw.displayName.trim()
        : defaults.displayName,
    handle:
      typeof raw.handle === "string" && raw.handle.trim()
        ? raw.handle.trim()
        : defaults.handle,
    motto: typeof raw.motto === "string" ? raw.motto : defaults.motto,
    heatmapTheme: heatmapThemeSchema.safeParse(raw.heatmapTheme).success
      ? (raw.heatmapTheme as UserProfile["heatmapTheme"])
      : defaults.heatmapTheme,
    colorMode: colorModeSchema.safeParse(raw.colorMode).success
      ? (raw.colorMode as UserProfile["colorMode"])
      : defaults.colorMode,
    targetYear:
      typeof raw.targetYear === "number" &&
      raw.targetYear >= 2020 &&
      raw.targetYear <= 2100
        ? Math.trunc(raw.targetYear)
        : defaults.targetYear,
    yearSettings,
    createdAt:
      typeof raw.createdAt === "string" ? raw.createdAt : defaults.createdAt,
    ...(typeof raw.lastMigratedAt === "string"
      ? { lastMigratedAt: raw.lastMigratedAt }
      : {}),
  };
}

export function normalizeYearSummary(
  id: string,
  raw: Record<string, unknown>
): YearSummary | null {
  const yearNum = typeof raw.year === "number" ? raw.year : Number(id);
  const parsed = yearSummarySchema.safeParse({ ...raw, year: yearNum });
  return parsed.success ? parsed.data : null;
}

export function normalizeRestDay(
  id: string,
  raw: Record<string, unknown>
): RestDay | null {
  const date = typeof raw.date === "string" ? raw.date : id;
  const parsed = restDaySchema.safeParse({ ...raw, date });
  return parsed.success ? parsed.data : null;
}

export function normalizeHabit(
  id: string,
  raw: Record<string, unknown>,
  fallbackTodayKey = toLocalDateKey(new Date())
): Habit {
  const createdAt =
    typeof raw.createdAt === "string" && raw.createdAt.length >= 10
      ? raw.createdAt
      : new Date().toISOString();
  const updatedAt =
    typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
      ? raw.updatedAt
      : createdAt;
  const minTarget =
    typeof raw.minTarget === "number" && raw.minTarget >= 1 ? raw.minTarget : 1;
  const stretchTarget =
    typeof raw.stretchTarget === "number" && raw.stretchTarget >= minTarget
      ? raw.stretchTarget
      : minTarget;
  const archived = Boolean(raw.archived);
  const startDate =
    typeof raw.startDate === "string" && isValidDateKey(raw.startDate)
      ? raw.startDate
      : isoToLocalDateKey(createdAt, fallbackTodayKey);
  const archivedAt =
    typeof raw.archivedAt === "string" && isValidDateKey(raw.archivedAt)
      ? raw.archivedAt
      : archived
      ? typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
        ? isoToLocalDateKey(updatedAt, fallbackTodayKey)
        : fallbackTodayKey
      : null;

  const scheduleParsed = habitScheduleSchema.safeParse(raw.schedule);
  const schedule: HabitSchedule = scheduleParsed.success
    ? scheduleParsed.data
    : { kind: "daily" };

  return {
    id,
    schemaVersion:
      typeof raw.schemaVersion === "number" ? raw.schemaVersion : 1,
    title:
      typeof raw.title === "string" && raw.title.trim()
        ? raw.title.trim()
        : "Untitled Habit",
    description: typeof raw.description === "string" ? raw.description : "",
    type: habitTypeSchema.safeParse(raw.type).success
      ? (raw.type as Habit["type"])
      : "boolean",
    unit:
      typeof raw.unit === "string" && raw.unit.trim() ? raw.unit.trim() : "day",
    minTarget,
    stretchTarget,
    startDate,
    schedule,
    pinned: Boolean(raw.pinned),
    archived,
    archivedAt,
    createdAt,
    updatedAt,
  };
}

export function normalizeHabitLog(
  id: string,
  raw: Record<string, unknown>
): HabitLog | null {
  const parsed = habitLogSchema.safeParse({ id, ...raw });
  if (parsed.success) return parsed.data;
  return null;
}

export function normalizeLegacyDayLog(
  id: string,
  raw: Record<string, unknown>
): LegacyDayLog | null {
  const dateKey =
    typeof raw.date === "string" && isValidDateKey(raw.date) ? raw.date : id;
  if (!isValidDateKey(dateKey)) return null;
  const parsed = legacyDayLogSchema.safeParse({ ...raw, date: dateKey });
  if (!parsed.success) return null;
  const normalizedEntries: LegacyDayLog["entries"] = {};
  for (const [habitId, entry] of Object.entries(parsed.data.entries)) {
    normalizedEntries[habitId] = {
      completed: entry.completed,
      value: entry.value,
      note: entry.note || "",
      updatedAt:
        entry.updatedAt || parsed.data.updatedAt || new Date().toISOString(),
    };
  }
  return {
    date: dateKey,
    entries: normalizedEntries,
    updatedAt: parsed.data.updatedAt || new Date().toISOString(),
  };
}

export function normalizeTask(
  id: string,
  raw: Record<string, unknown>,
  fallbackTodayKey = toLocalDateKey(new Date())
): PlannerTask {
  const createdAt =
    typeof raw.createdAt === "string" && raw.createdAt.length >= 10
      ? raw.createdAt
      : new Date().toISOString();
  const completed = Boolean(raw.completed);
  const completedAt =
    completed && typeof raw.completedAt === "string" ? raw.completedAt : null;
  const completedDate =
    completed &&
    typeof raw.completedDate === "string" &&
    isValidDateKey(raw.completedDate)
      ? raw.completedDate
      : completed && completedAt
      ? isoToLocalDateKey(completedAt, fallbackTodayKey)
      : null;

  const recurrenceParsed = recurrenceSchema.safeParse(raw.recurrence);
  const recurrence: TaskRecurrence = recurrenceParsed.success
    ? recurrenceParsed.data
    : "none";

  const snoozedUntil =
    typeof raw.snoozedUntil === "string" && isValidDateKey(raw.snoozedUntil)
      ? raw.snoozedUntil
      : null;

  const subtasks: TaskSubtask[] = Array.isArray(raw.subtasks)
    ? raw.subtasks
        .map((st) => taskSubtaskSchema.safeParse(st))
        .filter((r) => r.success)
        .map((r) => r.data)
    : [];

  const projectId =
    typeof raw.projectId === "string" && raw.projectId.trim()
      ? raw.projectId.trim().slice(0, 128)
      : null;

  const isReminder = Boolean(raw.isReminder);

  const reminderMinutesBefore =
    typeof raw.reminderMinutesBefore === "number" &&
    Number.isInteger(raw.reminderMinutesBefore) &&
    raw.reminderMinutesBefore >= 0 &&
    raw.reminderMinutesBefore <= 10080
      ? raw.reminderMinutesBefore
      : isReminder
      ? 30
      : null;

  const googleEventId =
    typeof raw.googleEventId === "string" && raw.googleEventId.trim()
      ? raw.googleEventId.trim().slice(0, 200)
      : null;
  const googleCalendarId =
    typeof raw.googleCalendarId === "string" && raw.googleCalendarId.trim()
      ? raw.googleCalendarId.trim().slice(0, 200)
      : null;
  const syncToGoogleCalendar =
    Boolean(raw.syncToGoogleCalendar) || googleEventId !== null;

  return {
    id,
    schemaVersion:
      typeof raw.schemaVersion === "number" ? raw.schemaVersion : 1,
    title:
      typeof raw.title === "string" && raw.title.trim()
        ? raw.title.trim()
        : "Untitled Task",
    description: typeof raw.description === "string" ? raw.description : "",
    priority: prioritySchema.safeParse(raw.priority).success
      ? (raw.priority as PlannerTask["priority"])
      : "medium",
    tag:
      typeof raw.tag === "string" && raw.tag.trim()
        ? raw.tag.trim()
        : "Personal",
    deadline:
      typeof raw.deadline === "string" &&
      /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(raw.deadline)
        ? raw.deadline
        : fallbackTodayKey,
    ...(projectId !== null ? { projectId } : {}),
    ...(isReminder ? { isReminder } : {}),
    ...(reminderMinutesBefore !== null ? { reminderMinutesBefore } : {}),
    ...(syncToGoogleCalendar ? { syncToGoogleCalendar } : {}),
    ...(googleEventId !== null ? { googleEventId } : {}),
    ...(googleCalendarId !== null ? { googleCalendarId } : {}),
    recurrence,
    snoozedUntil,
    subtasks,
    completed,
    completedAt,
    completedDate,
    createdAt,
  };
}

export const goalPeriodSchema = z.enum(["annual", "Q1", "Q2", "Q3", "Q4"]);

export const goalMilestoneSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(200),
  done: z.boolean().default(false),
  targetDate: dateKeySchema.nullable().optional(),
});

export const goalSchema = z.object({
  id: z.string().min(1).max(128),
  schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION).default(2),
  title: z.string().trim().min(1).max(160),
  description: z.string().max(2000).default(""),
  year: z.number().int().min(2020).max(2100),
  period: goalPeriodSchema.default("annual"),
  targetDate: dateKeySchema,
  linkedHabitIds: z.array(z.string().min(1).max(128)).max(30).default([]),
  linkedTaskIds: z.array(z.string().min(1).max(128)).max(50).default([]),
  linkedProjectIds: z.array(z.string().min(1).max(128)).max(30).default([]),
  milestones: z.array(goalMilestoneSchema).max(30).default([]),
  completed: z.boolean().default(false),
  createdAt: z.string().min(10).max(64),
  updatedAt: z.string().min(10).max(64),
});

export function normalizeGoal(
  id: string,
  raw: Record<string, unknown>,
  fallbackYear = new Date().getFullYear()
): Goal {
  const year =
    typeof raw.year === "number" &&
    Number.isInteger(raw.year) &&
    raw.year >= 2020 &&
    raw.year <= 2100
      ? raw.year
      : fallbackYear;
  const periodParsed = goalPeriodSchema.safeParse(raw.period);
  const period: GoalPeriod = periodParsed.success ? periodParsed.data : "annual";

  const milestones: GoalMilestone[] = Array.isArray(raw.milestones)
    ? raw.milestones
        .map((m) => goalMilestoneSchema.safeParse(m))
        .filter((r) => r.success)
        .map((r) => r.data)
    : [];

  const linkedHabitIds = Array.isArray(raw.linkedHabitIds)
    ? raw.linkedHabitIds
        .filter((x): x is string => typeof x === "string" && x.length > 0)
        .slice(0, 30)
    : [];

  const linkedTaskIds = Array.isArray(raw.linkedTaskIds)
    ? raw.linkedTaskIds
        .filter((x): x is string => typeof x === "string" && x.length > 0)
        .slice(0, 50)
    : [];

  const linkedProjectIds = Array.isArray(raw.linkedProjectIds)
    ? raw.linkedProjectIds
        .filter((x): x is string => typeof x === "string" && x.length > 0)
        .slice(0, 30)
    : [];

  const nowIso = new Date().toISOString();
  const createdAt =
    typeof raw.createdAt === "string" && raw.createdAt.length >= 10
      ? raw.createdAt
      : nowIso;
  const updatedAt =
    typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
      ? raw.updatedAt
      : createdAt;

  return {
    id,
    schemaVersion:
      typeof raw.schemaVersion === "number" ? raw.schemaVersion : 2,
    title:
      typeof raw.title === "string" && raw.title.trim()
        ? raw.title.trim().slice(0, 160)
        : "Untitled Goal",
    description: typeof raw.description === "string" ? raw.description : "",
    year,
    period,
    targetDate:
      typeof raw.targetDate === "string" && isValidDateKey(raw.targetDate)
        ? raw.targetDate
        : `${year}-12-31`,
    linkedHabitIds,
    linkedTaskIds,
    linkedProjectIds,
    milestones,
    completed: Boolean(raw.completed),
    createdAt,
    updatedAt,
  };
}

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine(
    (v) => /^https?:\/\/.+/i.test(v),
    "URL must start with http:// or https://"
  );

export const externalLinkSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().trim().min(1).max(80),
  url: safeHttpUrlSchema,
});

export const projectStatusSchema = z.enum([
  "planned",
  "active",
  "on_hold",
  "completed",
]);

export const projectProgressNoteSchema = z.object({
  id: z.string().min(1).max(64),
  date: dateKeySchema,
  summary: z.string().trim().min(1).max(1500),
  blocker: z.string().max(1000).default(""),
  createdAt: z.string().min(10).max(64),
});

export const projectSchema = z.object({
  id: z.string().min(1).max(128),
  schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION).default(2),
  name: z.string().trim().min(1).max(120),
  description: z.string().max(2000).default(""),
  status: projectStatusSchema.default("active"),
  startDate: dateKeySchema,
  deadline: dateKeySchema.nullable().default(null),
  links: z.array(externalLinkSchema).max(20).default([]),
  notes: z.array(projectProgressNoteSchema).max(100).default([]),
  archived: z.boolean().default(false),
  archivedAt: dateKeySchema.nullable().default(null),
  createdAt: z.string().min(10).max(64),
  updatedAt: z.string().min(10).max(64),
});

export function normalizeExternalLinks(raw: unknown, maxCount = 20): ProjectLink[] {
  if (!Array.isArray(raw)) return [];
  const out: ProjectLink[] = [];
  for (const item of raw) {
    const parsed = externalLinkSchema.safeParse(item);
    if (parsed.success) {
      out.push(parsed.data);
      if (out.length >= maxCount) break;
    }
  }
  return out;
}

export function normalizeProject(
  id: string,
  raw: Record<string, unknown>,
  fallbackTodayKey = toLocalDateKey(new Date())
): Project {
  const createdAt =
    typeof raw.createdAt === "string" && raw.createdAt.length >= 10
      ? raw.createdAt
      : new Date().toISOString();
  const updatedAt =
    typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
      ? raw.updatedAt
      : createdAt;
  const archived = Boolean(raw.archived);
  const startDate =
    typeof raw.startDate === "string" && isValidDateKey(raw.startDate)
      ? raw.startDate
      : isoToLocalDateKey(createdAt, fallbackTodayKey);
  const deadline =
    typeof raw.deadline === "string" && isValidDateKey(raw.deadline)
      ? raw.deadline
      : null;
  const archivedAt =
    typeof raw.archivedAt === "string" && isValidDateKey(raw.archivedAt)
      ? raw.archivedAt
      : archived
      ? typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
        ? isoToLocalDateKey(updatedAt, fallbackTodayKey)
        : fallbackTodayKey
      : null;
  const statusParsed = projectStatusSchema.safeParse(raw.status);
  const status: ProjectStatus = statusParsed.success
    ? statusParsed.data
    : "active";

  const notes: ProjectProgressNote[] = Array.isArray(raw.notes)
    ? raw.notes
        .map((n) => projectProgressNoteSchema.safeParse(n))
        .filter((r) => r.success)
        .map((r) => r.data)
        .slice(0, 100)
    : [];

  return {
    id,
    schemaVersion:
      typeof raw.schemaVersion === "number" ? raw.schemaVersion : 2,
    name:
      typeof raw.name === "string" && raw.name.trim()
        ? raw.name.trim().slice(0, 120)
        : "Untitled Project",
    description: typeof raw.description === "string" ? raw.description : "",
    status,
    startDate,
    deadline,
    links: normalizeExternalLinks(raw.links, 20),
    notes,
    archived,
    archivedAt,
    createdAt,
    updatedAt,
  };
}

export const weeklyReviewSchema = z.object({
  weekKey: z
    .string()
    .regex(/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/, "Week key must be YYYY-Www"),
  startKey: dateKeySchema,
  endKey: dateKeySchema,
  highlight: z.string().max(500).default(""),
  noteForNextWeek: z.string().max(2000).default(""),
  updatedAt: z.string().min(10).max(64),
});

export function normalizeWeeklyReview(
  weekId: string,
  raw: Record<string, unknown>
): WeeklyReview | null {
  if (!/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(weekId)) return null;
  const parsed = weeklyReviewSchema.safeParse({
    weekKey: weekId,
    startKey: typeof raw.startKey === "string" ? raw.startKey : "",
    endKey: typeof raw.endKey === "string" ? raw.endKey : "",
    highlight: typeof raw.highlight === "string" ? raw.highlight : "",
    noteForNextWeek:
      typeof raw.noteForNextWeek === "string" ? raw.noteForNextWeek : "",
    updatedAt:
      typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
        ? raw.updatedAt
        : new Date().toISOString(),
  });
  return parsed.success ? parsed.data : null;
}

export const journalMoodSchema = z.enum([
  "great",
  "good",
  "neutral",
  "low",
  "tough",
]);

export const dayNoteSchema = z.object({
  date: dateKeySchema,
  mood: journalMoodSchema.nullable().default(null),
  title: z.string().max(160).optional(),
  note: z.string().max(25000).default(""),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).optional(),
  prompt: z.string().max(300).optional(),
  updatedAt: z.string().min(10).max(64),
});

export function normalizeDayNote(
  dateId: string,
  raw: Record<string, unknown>
): DayNote | null {
  if (!isValidDateKey(dateId)) return null;
  const moodParsed = journalMoodSchema.safeParse(raw.mood);
  const tags = Array.isArray(raw.tags)
    ? Array.from(
        new Set(
          raw.tags
            .filter((t): t is string => typeof t === "string")
            .map((t) => t.trim().toLowerCase().slice(0, 40))
            .filter(Boolean)
        )
      ).slice(0, 15)
    : undefined;

  const parsed = dayNoteSchema.safeParse({
    date: dateId,
    mood: moodParsed.success ? moodParsed.data : null,
    ...(typeof raw.title === "string" && raw.title.trim()
      ? { title: raw.title.trim().slice(0, 160) }
      : {}),
    note: typeof raw.note === "string" ? raw.note.slice(0, 25000) : "",
    ...(tags && tags.length > 0 ? { tags } : {}),
    ...(typeof raw.prompt === "string" && raw.prompt.trim()
      ? { prompt: raw.prompt.trim().slice(0, 300) }
      : {}),
    updatedAt:
      typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
        ? raw.updatedAt
        : new Date().toISOString(),
  });
  return parsed.success ? parsed.data : null;
}

export const expensePaymentMethodSchema = z.enum(["upi", "cash", "card"]);
export const expenseRecurrenceFrequencySchema = z.enum([
  "daily",
  "weekly",
  "monthly",
]);

export const expenseCategorySchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(50),
  budgetPaise: z.number().int().min(1).max(1_000_000_000).nullable().default(null),
});

export const expenseSettingsSchema = z.object({
  schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION).default(2),
  monthlyBudgetPaise: z
    .number()
    .int()
    .min(1)
    .max(1_000_000_000)
    .nullable()
    .default(null),
  categories: z.array(expenseCategorySchema).min(1).max(40),
  updatedAt: z.string().min(10).max(64),
});

export const expenseSchema = z
  .object({
    id: z.string().min(1).max(160),
    schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION).default(2),
    amountPaise: z.number().int().min(1).max(1_000_000_000),
    categoryId: z.string().trim().min(1).max(64),
    paymentMethod: expensePaymentMethodSchema,
    date: dateKeySchema,
    note: z.string().max(300).default(""),
    recurringTemplateId: z.string().min(1).max(128).nullable().optional(),
    occurrenceKey: z.string().min(1).max(160).nullable().optional(),
    createdAt: z.string().min(10).max(64),
    updatedAt: z.string().min(10).max(64),
  })
  .strict();

export const expenseRecurrenceSchema = z
  .object({
    id: z.string().min(1).max(128),
    schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION).default(2),
    amountPaise: z.number().int().min(1).max(1_000_000_000),
    categoryId: z.string().trim().min(1).max(64),
    paymentMethod: expensePaymentMethodSchema,
    note: z.string().max(300).default(""),
    frequency: expenseRecurrenceFrequencySchema,
    startDate: dateKeySchema,
    lastGeneratedDate: dateKeySchema.nullable().default(null),
    active: z.boolean().default(true),
    createdAt: z.string().min(10).max(64),
    updatedAt: z.string().min(10).max(64),
  })
  .strict();

export function normalizeExpenseSettings(
  raw: Record<string, unknown>
): ExpenseSettings {
  const categories: ExpenseCategory[] = Array.isArray(raw.categories)
    ? raw.categories
        .map((c) => expenseCategorySchema.safeParse(c))
        .filter((r) => r.success)
        .map((r) => r.data)
        .slice(0, 40)
    : [];
  const monthlyBudgetPaise =
    typeof raw.monthlyBudgetPaise === "number" &&
    Number.isInteger(raw.monthlyBudgetPaise) &&
    raw.monthlyBudgetPaise >= 1 &&
    raw.monthlyBudgetPaise <= 1_000_000_000
      ? raw.monthlyBudgetPaise
      : null;

  return {
    schemaVersion:
      typeof raw.schemaVersion === "number" ? raw.schemaVersion : 2,
    monthlyBudgetPaise,
    categories:
      categories.length > 0
        ? categories
        : DEFAULT_EXPENSE_CATEGORIES.map((c) => ({ ...c })),
    updatedAt:
      typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
        ? raw.updatedAt
        : new Date().toISOString(),
  };
}

export function normalizeExpense(
  id: string,
  raw: Record<string, unknown>,
  fallbackTodayKey = toLocalDateKey(new Date())
): Expense | null {
  const amountPaise =
    typeof raw.amountPaise === "number" &&
    Number.isInteger(raw.amountPaise) &&
    raw.amountPaise >= 1 &&
    raw.amountPaise <= 1_000_000_000
      ? raw.amountPaise
      : null;
  if (amountPaise === null) return null;

  const pmParsed = expensePaymentMethodSchema.safeParse(raw.paymentMethod);
  const paymentMethod: ExpensePaymentMethod = pmParsed.success
    ? pmParsed.data
    : "upi";
  const date =
    typeof raw.date === "string" && isValidDateKey(raw.date)
      ? raw.date
      : fallbackTodayKey;
  const nowIso = new Date().toISOString();
  const createdAt =
    typeof raw.createdAt === "string" && raw.createdAt.length >= 10
      ? raw.createdAt
      : nowIso;
  const updatedAt =
    typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
      ? raw.updatedAt
      : createdAt;

  return {
    id,
    schemaVersion:
      typeof raw.schemaVersion === "number" ? raw.schemaVersion : 2,
    amountPaise,
    categoryId:
      typeof raw.categoryId === "string" && raw.categoryId.trim()
        ? raw.categoryId.trim().slice(0, 64)
        : "other",
    paymentMethod,
    date,
    note: typeof raw.note === "string" ? raw.note.slice(0, 300) : "",
    recurringTemplateId:
      typeof raw.recurringTemplateId === "string" &&
      raw.recurringTemplateId.trim()
        ? raw.recurringTemplateId.trim().slice(0, 128)
        : null,
    occurrenceKey:
      typeof raw.occurrenceKey === "string" && raw.occurrenceKey.trim()
        ? raw.occurrenceKey.trim().slice(0, 160)
        : null,
    createdAt,
    updatedAt,
  };
}

export function normalizeExpenseRecurrence(
  id: string,
  raw: Record<string, unknown>,
  fallbackTodayKey = toLocalDateKey(new Date())
): ExpenseRecurrence | null {
  const amountPaise =
    typeof raw.amountPaise === "number" &&
    Number.isInteger(raw.amountPaise) &&
    raw.amountPaise >= 1 &&
    raw.amountPaise <= 1_000_000_000
      ? raw.amountPaise
      : null;
  if (amountPaise === null) return null;

  const freqParsed = expenseRecurrenceFrequencySchema.safeParse(raw.frequency);
  const frequency: ExpenseRecurrenceFrequency = freqParsed.success
    ? freqParsed.data
    : "monthly";
  const pmParsed = expensePaymentMethodSchema.safeParse(raw.paymentMethod);
  const paymentMethod: ExpensePaymentMethod = pmParsed.success
    ? pmParsed.data
    : "upi";
  const startDate =
    typeof raw.startDate === "string" && isValidDateKey(raw.startDate)
      ? raw.startDate
      : fallbackTodayKey;
  const lastGeneratedDate =
    typeof raw.lastGeneratedDate === "string" &&
    isValidDateKey(raw.lastGeneratedDate)
      ? raw.lastGeneratedDate
      : null;
  const nowIso = new Date().toISOString();
  const createdAt =
    typeof raw.createdAt === "string" && raw.createdAt.length >= 10
      ? raw.createdAt
      : nowIso;
  const updatedAt =
    typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
      ? raw.updatedAt
      : createdAt;

  return {
    id,
    schemaVersion:
      typeof raw.schemaVersion === "number" ? raw.schemaVersion : 2,
    amountPaise,
    categoryId:
      typeof raw.categoryId === "string" && raw.categoryId.trim()
        ? raw.categoryId.trim().slice(0, 64)
        : "other",
    paymentMethod,
    note: typeof raw.note === "string" ? raw.note.slice(0, 300) : "",
    frequency,
    startDate,
    lastGeneratedDate,
    active: raw.active === undefined ? true : Boolean(raw.active),
    createdAt,
    updatedAt,
  };
}

export const achievementTypeSchema = z.enum([
  "certificate",
  "patent",
  "hackathon",
  "event",
  "other",
]);

export const achievementSchema = z
  .object({
    id: z.string().min(1).max(128),
    schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION).default(2),
    title: z.string().trim().min(1).max(160),
    type: achievementTypeSchema,
    date: dateKeySchema,
    issuer: z.string().max(120).default(""),
    description: z.string().max(2000).default(""),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    links: z.array(externalLinkSchema).max(10).default([]),
    createdAt: z.string().min(10).max(64),
    updatedAt: z.string().min(10).max(64),
  })
  .strict();

export function normalizeAchievement(
  id: string,
  raw: Record<string, unknown>,
  fallbackTodayKey = toLocalDateKey(new Date())
): Achievement | null {
  const title =
    typeof raw.title === "string" && raw.title.trim()
      ? raw.title.trim().slice(0, 160)
      : "";
  if (!title) return null;

  const typeParsed = achievementTypeSchema.safeParse(raw.type);
  const type: AchievementType = typeParsed.success
    ? typeParsed.data
    : "other";
  const date =
    typeof raw.date === "string" && isValidDateKey(raw.date)
      ? raw.date
      : fallbackTodayKey;
  const tags = Array.isArray(raw.tags)
    ? Array.from(
        new Set(
          raw.tags
            .filter((t): t is string => typeof t === "string")
            .map((t) => t.trim().toLowerCase().slice(0, 40))
            .filter(Boolean)
        )
      ).slice(0, 20)
    : [];
  const nowIso = new Date().toISOString();
  const createdAt =
    typeof raw.createdAt === "string" && raw.createdAt.length >= 10
      ? raw.createdAt
      : nowIso;
  const updatedAt =
    typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
      ? raw.updatedAt
      : createdAt;

  return {
    id,
    schemaVersion:
      typeof raw.schemaVersion === "number" ? raw.schemaVersion : 2,
    title,
    type,
    date,
    issuer: typeof raw.issuer === "string" ? raw.issuer.trim().slice(0, 120) : "",
    description:
      typeof raw.description === "string"
        ? raw.description.slice(0, 2000)
        : "",
    tags,
    links: normalizeExternalLinks(raw.links, 10),
    createdAt,
    updatedAt,
  };
}

export const calendarEventStatusSchema = z.enum(["confirmed", "tentative"]);

export const calendarEventSchema = z
  .object({
    id: z.string().min(1).max(160),
    schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION).default(2),
    googleEventId: z.string().min(1).max(200),
    calendarId: z.string().min(1).max(200),
    calendarName: z.string().max(120).default("Google Calendar"),
    title: z.string().trim().min(1).max(200),
    description: z.string().max(2000).default(""),
    location: z.string().max(300).default(""),
    allDay: z.boolean(),
    startDate: dateKeySchema,
    endDate: dateKeySchema,
    startDateTime: z.string().min(10).max(64).nullable().default(null),
    endDateTime: z.string().min(10).max(64).nullable().default(null),
    isBirthday: z.boolean().default(false),
    isHoliday: z.boolean().default(false),
    isFromGmail: z.boolean().default(false),
    eventType: z.string().max(40).optional(),
    reminderMinutes: z.number().int().min(0).max(40320).nullable().optional(),
    status: calendarEventStatusSchema.default("confirmed"),
    htmlLink: z
      .string()
      .max(500)
      .refine((v) => v.startsWith("https://") || v.startsWith("http://"))
      .nullable()
      .default(null),
    updatedAt: z.string().min(10).max(64),
  })
  .strict();

export const googleCalendarStatusSchema = z
  .object({
    schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION).default(2),
    connected: z.boolean().default(false),
    canWrite: z.boolean().default(false),
    email: z.string().email().max(160).nullable().default(null),
    lastSyncedAt: z.string().min(10).max(64).nullable().default(null),
    lastSyncError: z.string().max(300).nullable().default(null),
    watchExpiresAt: z.string().min(10).max(64).nullable().default(null),
    calendarCount: z.number().int().min(0).max(100).default(0),
    webhookActive: z.boolean().default(false),
    updatedAt: z.string().min(10).max(64),
  })
  .strict();

export function normalizeCalendarEvent(
  id: string,
  raw: Record<string, unknown>
): CalendarEvent | null {
  const title =
    typeof raw.title === "string" && raw.title.trim()
      ? raw.title.trim().slice(0, 200)
      : "";
  const googleEventId =
    typeof raw.googleEventId === "string" && raw.googleEventId.trim()
      ? raw.googleEventId.trim().slice(0, 200)
      : "";
  const calendarId =
    typeof raw.calendarId === "string" && raw.calendarId.trim()
      ? raw.calendarId.trim().slice(0, 200)
      : "";
  const startDate =
    typeof raw.startDate === "string" && isValidDateKey(raw.startDate)
      ? raw.startDate
      : "";
  if (!title || !googleEventId || !calendarId || !startDate) return null;

  const endDate =
    typeof raw.endDate === "string" &&
    isValidDateKey(raw.endDate) &&
    raw.endDate >= startDate
      ? raw.endDate
      : startDate;
  const htmlLinkRaw = typeof raw.htmlLink === "string" ? raw.htmlLink.trim() : "";
  const htmlLink =
    htmlLinkRaw.startsWith("https://") || htmlLinkRaw.startsWith("http://")
      ? htmlLinkRaw.slice(0, 500)
      : null;
  const statusParsed = calendarEventStatusSchema.safeParse(raw.status);
  const status: CalendarEventStatus = statusParsed.success
    ? statusParsed.data
    : "confirmed";

  return {
    id,
    schemaVersion:
      typeof raw.schemaVersion === "number" ? raw.schemaVersion : 2,
    googleEventId,
    calendarId,
    calendarName:
      typeof raw.calendarName === "string" && raw.calendarName.trim()
        ? raw.calendarName.trim().slice(0, 120)
        : "Google Calendar",
    title,
    description:
      typeof raw.description === "string" ? raw.description.slice(0, 2000) : "",
    location:
      typeof raw.location === "string" ? raw.location.slice(0, 300) : "",
    allDay: Boolean(raw.allDay),
    startDate,
    endDate,
    startDateTime:
      typeof raw.startDateTime === "string" && raw.startDateTime.length >= 10
        ? raw.startDateTime.slice(0, 64)
        : null,
    endDateTime:
      typeof raw.endDateTime === "string" && raw.endDateTime.length >= 10
        ? raw.endDateTime.slice(0, 64)
        : null,
    isBirthday: Boolean(raw.isBirthday),
    isHoliday:
      raw.isHoliday !== undefined
        ? Boolean(raw.isHoliday)
        : calendarId.toLowerCase().includes("#holiday@group"),
    isFromGmail:
      raw.isFromGmail !== undefined
        ? Boolean(raw.isFromGmail)
        : raw.eventType === "fromGmail",
    eventType:
      typeof raw.eventType === "string" ? raw.eventType.slice(0, 40) : "default",
    reminderMinutes:
      typeof raw.reminderMinutes === "number" &&
      Number.isInteger(raw.reminderMinutes) &&
      raw.reminderMinutes >= 0 &&
      raw.reminderMinutes <= 40320
        ? raw.reminderMinutes
        : null,
    status,
    htmlLink,
    updatedAt:
      typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
        ? raw.updatedAt.slice(0, 64)
        : new Date().toISOString(),
  };
}

export function normalizeGoogleCalendarStatus(
  raw: Record<string, unknown> | undefined
): GoogleCalendarStatus {
  const nowIso = new Date().toISOString();
  if (!raw) {
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      connected: false,
      canWrite: false,
      email: null,
      lastSyncedAt: null,
      lastSyncError: null,
      watchExpiresAt: null,
      calendarCount: 0,
      webhookActive: false,
      updatedAt: nowIso,
    };
  }
  return {
    schemaVersion:
      typeof raw.schemaVersion === "number" ? raw.schemaVersion : 2,
    connected: Boolean(raw.connected),
    canWrite: Boolean(raw.canWrite),
    email:
      typeof raw.email === "string" && raw.email.includes("@")
        ? raw.email.slice(0, 160)
        : null,
    lastSyncedAt:
      typeof raw.lastSyncedAt === "string" && raw.lastSyncedAt.length >= 10
        ? raw.lastSyncedAt.slice(0, 64)
        : null,
    lastSyncError:
      typeof raw.lastSyncError === "string" && raw.lastSyncError.trim()
        ? raw.lastSyncError.trim().slice(0, 300)
        : null,
    watchExpiresAt:
      typeof raw.watchExpiresAt === "string" && raw.watchExpiresAt.length >= 10
        ? raw.watchExpiresAt.slice(0, 64)
        : null,
    calendarCount:
      typeof raw.calendarCount === "number" && Number.isFinite(raw.calendarCount)
        ? Math.max(0, Math.trunc(raw.calendarCount))
        : 0,
    webhookActive: Boolean(raw.webhookActive),
    updatedAt:
      typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
        ? raw.updatedAt.slice(0, 64)
        : nowIso,
  };
}

export const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be HH:MM");

export const meetingCategorySchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(50),
});

export const meetingSettingsSchema = z.object({
  schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION).default(2),
  categories: z.array(meetingCategorySchema).min(1).max(40),
  updatedAt: z.string().min(10).max(64),
});

export const meetingActionItemSchema = z.object({
  id: z.string().min(1).max(64),
  text: z.string().trim().min(1).max(300),
  assignee: z.string().max(80).default(""),
  dueDate: dateKeySchema.nullable().default(null),
  completed: z.boolean().default(false),
  linkedTaskId: z.string().min(1).max(128).nullable().default(null),
});

export const meetingNoteSchema = z
  .object({
    id: z.string().min(1).max(128),
    schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION).default(2),
    title: z.string().trim().min(1).max(160),
    categoryId: z.string().trim().min(1).max(64),
    groupName: z.string().max(120).default(""),
    date: dateKeySchema,
    startTime: timeStringSchema.nullable().default(null),
    endTime: timeStringSchema.nullable().default(null),
    location: z.string().max(140).default(""),
    attendees: z.array(z.string().trim().min(1).max(80)).max(50).default([]),
    agenda: z.string().max(4000).default(""),
    minutes: z.string().max(25000).default(""),
    decisions: z.array(z.string().trim().min(1).max(300)).max(50).default([]),
    actionItems: z.array(meetingActionItemSchema).max(60).default([]),
    tags: z.array(z.string().trim().min(1).max(40)).max(15).default([]),
    projectId: z.string().min(1).max(128).nullable().default(null),
    goalId: z.string().min(1).max(128).nullable().default(null),
    calendarEventId: z.string().min(1).max(200).nullable().default(null),
    archived: z.boolean().default(false),
    archivedAt: dateKeySchema.nullable().default(null),
    createdAt: z.string().min(10).max(64),
    updatedAt: z.string().min(10).max(64),
  })
  .strict();

export function normalizeMeetingSettings(
  raw: Record<string, unknown>
): MeetingSettings {
  const categories: MeetingCategory[] = Array.isArray(raw.categories)
    ? raw.categories
        .map((c) => meetingCategorySchema.safeParse(c))
        .filter((r) => r.success)
        .map((r) => r.data)
        .slice(0, 40)
    : [];

  return {
    schemaVersion:
      typeof raw.schemaVersion === "number" ? raw.schemaVersion : 2,
    categories:
      categories.length > 0
        ? categories
        : DEFAULT_MEETING_CATEGORIES.map((c) => ({ ...c })),
    updatedAt:
      typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
        ? raw.updatedAt.slice(0, 64)
        : new Date().toISOString(),
  };
}

export function normalizeMeetingNote(
  id: string,
  raw: Record<string, unknown>,
  fallbackTodayKey = toLocalDateKey(new Date())
): MeetingNote | null {
  const title =
    typeof raw.title === "string" && raw.title.trim()
      ? raw.title.trim().slice(0, 160)
      : "";
  if (!title) return null;

  const categoryId =
    typeof raw.categoryId === "string" && raw.categoryId.trim()
      ? raw.categoryId.trim().slice(0, 64)
      : "other";
  const date =
    typeof raw.date === "string" && isValidDateKey(raw.date)
      ? raw.date
      : fallbackTodayKey;
  const startTime =
    typeof raw.startTime === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.startTime)
      ? raw.startTime
      : null;
  const endTime =
    typeof raw.endTime === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.endTime)
      ? raw.endTime
      : null;

  const attendees = Array.isArray(raw.attendees)
    ? Array.from(
        new Set(
          raw.attendees
            .filter((a): a is string => typeof a === "string")
            .map((a) => a.trim().slice(0, 80))
            .filter(Boolean)
        )
      ).slice(0, 50)
    : [];

  const decisions = Array.isArray(raw.decisions)
    ? raw.decisions
        .filter((d): d is string => typeof d === "string")
        .map((d) => d.trim().slice(0, 300))
        .filter(Boolean)
        .slice(0, 50)
    : [];

  const actionItems: MeetingActionItem[] = Array.isArray(raw.actionItems)
    ? raw.actionItems
        .map((item, idx) => {
          if (!item || typeof item !== "object") return null;
          const r = item as Record<string, unknown>;
          const text =
            typeof r.text === "string" ? r.text.trim().slice(0, 300) : "";
          if (!text) return null;
          return {
            id:
              typeof r.id === "string" && r.id.trim()
                ? r.id.trim().slice(0, 64)
                : `act_${idx + 1}`,
            text,
            assignee:
              typeof r.assignee === "string"
                ? r.assignee.trim().slice(0, 80)
                : "",
            dueDate:
              typeof r.dueDate === "string" && isValidDateKey(r.dueDate)
                ? r.dueDate
                : null,
            completed: Boolean(r.completed),
            linkedTaskId:
              typeof r.linkedTaskId === "string" && r.linkedTaskId.trim()
                ? r.linkedTaskId.trim().slice(0, 128)
                : null,
          };
        })
        .filter((a): a is MeetingActionItem => a !== null)
        .slice(0, 60)
    : [];

  const tags = Array.isArray(raw.tags)
    ? Array.from(
        new Set(
          raw.tags
            .filter((t): t is string => typeof t === "string")
            .map((t) => t.trim().toLowerCase().slice(0, 40))
            .filter(Boolean)
        )
      ).slice(0, 15)
    : [];

  const archived = Boolean(raw.archived);
  const archivedAt = archived
    ? typeof raw.archivedAt === "string" && isValidDateKey(raw.archivedAt)
      ? raw.archivedAt
      : fallbackTodayKey
    : null;
  const nowIso = new Date().toISOString();
  const createdAt =
    typeof raw.createdAt === "string" && raw.createdAt.length >= 10
      ? raw.createdAt.slice(0, 64)
      : nowIso;
  const updatedAt =
    typeof raw.updatedAt === "string" && raw.updatedAt.length >= 10
      ? raw.updatedAt.slice(0, 64)
      : createdAt;

  return {
    id,
    schemaVersion:
      typeof raw.schemaVersion === "number" ? raw.schemaVersion : 2,
    title,
    categoryId,
    groupName:
      typeof raw.groupName === "string"
        ? raw.groupName.trim().slice(0, 120)
        : "",
    date,
    startTime,
    endTime,
    location:
      typeof raw.location === "string" ? raw.location.trim().slice(0, 140) : "",
    attendees,
    agenda: typeof raw.agenda === "string" ? raw.agenda.slice(0, 4000) : "",
    minutes: typeof raw.minutes === "string" ? raw.minutes.slice(0, 25000) : "",
    decisions,
    actionItems,
    tags,
    projectId:
      typeof raw.projectId === "string" && raw.projectId.trim()
        ? raw.projectId.trim().slice(0, 128)
        : null,
    goalId:
      typeof raw.goalId === "string" && raw.goalId.trim()
        ? raw.goalId.trim().slice(0, 128)
        : null,
    calendarEventId:
      typeof raw.calendarEventId === "string" && raw.calendarEventId.trim()
        ? raw.calendarEventId.trim().slice(0, 200)
        : null,
    archived,
    archivedAt,
    createdAt,
    updatedAt,
  };
}
