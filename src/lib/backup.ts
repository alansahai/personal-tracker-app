import {
  collection,
  doc,
  getDoc,
  getDocs,
  writeBatch,
  Firestore,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  CURRENT_SCHEMA_VERSION,
  Habit,
  HabitLog,
  PlannerTask,
  UserProfile,
} from "@/types/tracker";
import {
  BackupFileData,
  backupFileSchema,
  normalizeAchievement,
  normalizeCalendarEvent,
  normalizeDayNote,
  normalizeExpense,
  normalizeExpenseRecurrence,
  normalizeExpenseSettings,
  normalizeGoal,
  normalizeHabit,
  normalizeHabitLog,
  normalizeLegacyDayLog,
  normalizeMeetingNote,
  normalizeMeetingSettings,
  normalizeProfile,
  normalizeProject,
  normalizeRestDay,
  normalizeTask,
  normalizeWeeklyReview,
  normalizeYearSummary,
} from "@/lib/schemas";
import { buildHabitLogDocId, deriveHabitLogStatus } from "@/lib/scoring";

export interface BackupPayloadV2 {
  exportedAt: string;
  schemaVersion: 2;
  projectId: string;
  uid: string;
  email: string;
  profile: Record<string, unknown> | null;
  habits: Array<Record<string, unknown> & { id: string }>;
  habitLogs: Array<Record<string, unknown> & { id: string }>;
  logs: Array<Record<string, unknown> & { id: string }>;
  tasks: Array<Record<string, unknown> & { id: string }>;
  projects: Array<Record<string, unknown> & { id: string }>;
  expenses: Array<Record<string, unknown> & { id: string }>;
  expenseRecurrences: Array<Record<string, unknown> & { id: string }>;
  expenseSettings: Record<string, unknown> | null;
  achievements: Array<Record<string, unknown> & { id: string }>;
  meetings: Array<Record<string, unknown> & { id: string }>;
  meetingSettings: Record<string, unknown> | null;
  calendarEvents: Array<Record<string, unknown> & { id: string }>;
  restDays: Array<Record<string, unknown> & { id: string }>;
  yearSummaries: Array<Record<string, unknown> & { id: string }>;
  goals: Array<Record<string, unknown> & { id: string }>;
  weeklyReviews: Array<Record<string, unknown> & { id: string }>;
  dayNotes: Array<Record<string, unknown> & { id: string }>;
}

/**
 * Strictly read-only export of all Firestore collections for the current user.
 * Reads both V2 `habitLogs` and legacy V1 `logs` without mutating state.
 */
export async function exportUserDataReadOnly(
  uid: string,
  email: string,
  firestore: Firestore = db
): Promise<BackupPayloadV2> {
  const [
    profileSnap,
    habitsSnap,
    habitLogsSnap,
    legacyLogsSnap,
    tasksSnap,
    projectsSnap,
    expensesSnap,
    expenseRecSnap,
    expenseSettingsSnap,
    achievementsSnap,
    meetingsSnap,
    meetingSettingsSnap,
    calendarEventsSnap,
    restDaysSnap,
    yearSummariesSnap,
    goalsSnap,
    weeklyReviewsSnap,
    dayNotesSnap,
  ] = await Promise.all([
    getDoc(doc(firestore, "users", uid)),
    getDocs(collection(firestore, "users", uid, "habits")),
    getDocs(collection(firestore, "users", uid, "habitLogs")),
    getDocs(collection(firestore, "users", uid, "logs")),
    getDocs(collection(firestore, "users", uid, "tasks")),
    getDocs(collection(firestore, "users", uid, "projects")),
    getDocs(collection(firestore, "users", uid, "expenses")),
    getDocs(collection(firestore, "users", uid, "expenseRecurrences")),
    getDoc(doc(firestore, "users", uid, "expenseSettings", "config")),
    getDocs(collection(firestore, "users", uid, "achievements")),
    getDocs(collection(firestore, "users", uid, "meetings")),
    getDoc(doc(firestore, "users", uid, "meetingSettings", "config")),
    getDocs(collection(firestore, "users", uid, "calendarEvents")),
    getDocs(collection(firestore, "users", uid, "restDays")),
    getDocs(collection(firestore, "users", uid, "yearSummaries")),
    getDocs(collection(firestore, "users", uid, "goals")),
    getDocs(collection(firestore, "users", uid, "weeklyReviews")),
    getDocs(collection(firestore, "users", uid, "dayNotes")),
  ]);

  const mapDocs = (docs: Array<{ id: string; data: () => unknown }>) =>
    docs.map((d) => ({
      id: d.id,
      ...(d.data() as Record<string, unknown>),
    }));

  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: 2,
    projectId: firestore.app.options.projectId || "alan-personal-tracker",
    uid,
    email,
    profile: profileSnap.exists()
      ? (profileSnap.data() as Record<string, unknown>)
      : null,
    habits: mapDocs(habitsSnap.docs),
    habitLogs: mapDocs(habitLogsSnap.docs),
    logs: mapDocs(legacyLogsSnap.docs),
    tasks: mapDocs(tasksSnap.docs),
    projects: mapDocs(projectsSnap.docs),
    expenses: mapDocs(expensesSnap.docs),
    expenseRecurrences: mapDocs(expenseRecSnap.docs),
    expenseSettings: expenseSettingsSnap.exists()
      ? (expenseSettingsSnap.data() as Record<string, unknown>)
      : null,
    achievements: mapDocs(achievementsSnap.docs),
    meetings: mapDocs(meetingsSnap.docs),
    meetingSettings: meetingSettingsSnap.exists()
      ? (meetingSettingsSnap.data() as Record<string, unknown>)
      : null,
    calendarEvents: mapDocs(calendarEventsSnap.docs),
    restDays: mapDocs(restDaysSnap.docs),
    yearSummaries: mapDocs(yearSummariesSnap.docs),
    goals: mapDocs(goalsSnap.docs),
    weeklyReviews: mapDocs(weeklyReviewsSnap.docs),
    dayNotes: mapDocs(dayNotesSnap.docs),
  };
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportHabitLogsToCsv(
  habitLogs: HabitLog[],
  habits: Habit[]
): string {
  const titleById = new Map(habits.map((h) => [h.id, h.title]));
  const unitById = new Map(habits.map((h) => [h.id, h.unit]));
  const headers = [
    "date",
    "habitId",
    "habitTitle",
    "habitType",
    "value",
    "unit",
    "minTargetSnapshot",
    "stretchTargetSnapshot",
    "derivedCompleted",
    "derivedStretched",
    "note",
    "updatedAt",
  ];
  const sorted = [...habitLogs].sort((a, b) => a.id.localeCompare(b.id));
  const rows = sorted.map((log) => {
    const status = deriveHabitLogStatus(log);
    return [
      log.date,
      log.habitId,
      titleById.get(log.habitId) || log.habitId,
      log.habitType,
      log.value,
      unitById.get(log.habitId) || "",
      log.minTargetSnapshot,
      log.stretchTargetSnapshot,
      status.completed,
      status.stretched,
      log.note || "",
      log.updatedAt,
    ]
      .map(escapeCsvCell)
      .join(",");
  });
  return [headers.join(","), ...rows].join("\n");
}

export function exportTasksToCsv(tasks: PlannerTask[]): string {
  const headers = [
    "id",
    "title",
    "description",
    "priority",
    "tag",
    "deadline",
    "completed",
    "completedDate",
    "completedAt",
    "createdAt",
  ];
  const sorted = [...tasks].sort((a, b) =>
    a.deadline.localeCompare(b.deadline)
  );
  const rows = sorted.map((t) =>
    [
      t.id,
      t.title,
      t.description,
      t.priority,
      t.tag,
      t.deadline,
      t.completed,
      t.completedDate || "",
      t.completedAt || "",
      t.createdAt,
    ]
      .map(escapeCsvCell)
      .join(",")
  );
  return [headers.join(","), ...rows].join("\n");
}

export function parseAndValidateBackupJson(rawText: string): BackupFileData {
  let json: unknown;
  try {
    json = JSON.parse(rawText);
  } catch {
    throw new Error("Invalid JSON file.");
  }
  const parsed = backupFileSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error(
      `Invalid backup format: ${parsed.error.issues[0]?.message || "schema mismatch"}`
    );
  }
  return parsed.data;
}

export interface BackupImportResult {
  restoredProfile: boolean;
  restoredHabits: number;
  restoredHabitLogs: number;
  restoredTasks: number;
  restoredProjects: number;
  restoredExpenses: number;
  restoredExpenseRecurrences: number;
  restoredExpenseSettings: boolean;
  restoredAchievements: number;
  restoredMeetings: number;
  restoredMeetingSettings: boolean;
  restoredCalendarEvents: number;
  restoredRestDays: number;
  restoredYearSummaries: number;
  restoredGoals: number;
  restoredWeeklyReviews: number;
  restoredDayNotes: number;
}

/**
 * Restores a validated V1 or V2 JSON backup into `users/{uid}` in Firestore.
 * Writes normalized V2 `habits`, `habitLogs`, and `tasks` documents so all
 * imports pass Phase 1 Firestore security rules cleanly.
 */
export async function importBackupToFirestore(
  firestore: Firestore,
  uid: string,
  backup: BackupFileData,
  defaultProfile: UserProfile
): Promise<BackupImportResult> {
  const ops: Array<{
    ref: ReturnType<typeof doc>;
    data: Record<string, unknown>;
  }> = [];

  let restoredProfile = false;
  if (backup.profile) {
    const normalizedProfile = normalizeProfile(
      backup.profile as Record<string, unknown>,
      defaultProfile
    );
    ops.push({
      ref: doc(firestore, "users", uid),
      data: {
        ...normalizedProfile,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      },
    });
    restoredProfile = true;
  }

  const habitById: Record<string, Habit> = {};
  let restoredHabits = 0;
  for (const rawHabit of backup.habits) {
    const id = typeof rawHabit.id === "string" ? rawHabit.id : "";
    if (!id) continue;
    const normalized = normalizeHabit(id, rawHabit);
    const v2Habit: Habit = {
      ...normalized,
      schemaVersion: CURRENT_SCHEMA_VERSION,
    };
    habitById[id] = v2Habit;
    const { id: _id, ...rest } = v2Habit;
    void _id;
    ops.push({
      ref: doc(firestore, "users", uid, "habits", id),
      data: rest,
    });
    restoredHabits++;
  }

  const seenLogIds = new Set<string>();
  let restoredHabitLogs = 0;

  // Prefer V2 habitLogs if present
  for (const rawLog of backup.habitLogs || []) {
    const id = typeof rawLog.id === "string" ? rawLog.id : "";
    if (!id) continue;
    const normalized = normalizeHabitLog(id, rawLog);
    if (!normalized) continue;
    seenLogIds.add(normalized.id);
    const { id: _id, ...rest } = normalized;
    void _id;
    ops.push({
      ref: doc(firestore, "users", uid, "habitLogs", normalized.id),
      data: rest,
    });
    restoredHabitLogs++;
  }

  // Also expand V1 nested logs into habitLogs if not already restored from V2 habitLogs
  for (const rawDay of backup.logs || []) {
    const rawId = typeof rawDay.id === "string" ? rawDay.id : "";
    const normalizedDay = normalizeLegacyDayLog(rawId, rawDay);
    if (!normalizedDay) continue;
    for (const [habitId, entry] of Object.entries(normalizedDay.entries)) {
      const docId = buildHabitLogDocId(normalizedDay.date, habitId);
      if (seenLogIds.has(docId)) continue;
      seenLogIds.add(docId);
      const habit = habitById[habitId];
      const habitType = habit ? habit.type : "boolean";
      const minSnap = habit ? Math.max(1, habit.minTarget) : 1;
      const stretchSnap = habit
        ? Math.max(minSnap, habit.stretchTarget)
        : 1;
      const value =
        habitType === "boolean"
          ? entry.completed
            ? Math.max(1, entry.value || 1)
            : 0
          : Math.max(0, entry.value);
      ops.push({
        ref: doc(firestore, "users", uid, "habitLogs", docId),
        data: {
          schemaVersion: 2,
          habitId,
          date: normalizedDay.date,
          habitType,
          value,
          minTargetSnapshot: minSnap,
          stretchTargetSnapshot: stretchSnap,
          note: entry.note || "",
          updatedAt: entry.updatedAt || normalizedDay.updatedAt,
        },
      });
      restoredHabitLogs++;
    }
  }

  let restoredTasks = 0;
  for (const rawTask of backup.tasks) {
    const id = typeof rawTask.id === "string" ? rawTask.id : "";
    if (!id) continue;
    const normalized = normalizeTask(id, rawTask);
    const v2Task: PlannerTask = {
      ...normalized,
      schemaVersion: CURRENT_SCHEMA_VERSION,
    };
    const { id: _id, ...rest } = v2Task;
    void _id;
    ops.push({
      ref: doc(firestore, "users", uid, "tasks", id),
      data: rest,
    });
    restoredTasks++;
  }

  let restoredProjects = 0;
  for (const rawProject of backup.projects || []) {
    const id = typeof rawProject.id === "string" ? rawProject.id : "";
    if (!id) continue;
    const normalized = normalizeProject(id, rawProject);
    const { id: _id, ...rest } = normalized;
    void _id;
    ops.push({
      ref: doc(firestore, "users", uid, "projects", id),
      data: {
        ...rest,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      },
    });
    restoredProjects++;
  }

  let restoredExpenseSettings = false;
  if (backup.expenseSettings) {
    const normalizedSettings = normalizeExpenseSettings(
      backup.expenseSettings as Record<string, unknown>
    );
    ops.push({
      ref: doc(firestore, "users", uid, "expenseSettings", "config"),
      data: {
        ...normalizedSettings,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      },
    });
    restoredExpenseSettings = true;
  }

  let restoredExpenses = 0;
  for (const rawExp of backup.expenses || []) {
    const id = typeof rawExp.id === "string" ? rawExp.id : "";
    if (!id) continue;
    const normalized = normalizeExpense(id, rawExp);
    if (!normalized) continue;
    const { id: _id, ...rest } = normalized;
    void _id;
    ops.push({
      ref: doc(firestore, "users", uid, "expenses", id),
      data: {
        ...rest,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      },
    });
    restoredExpenses++;
  }

  let restoredExpenseRecurrences = 0;
  for (const rawRec of backup.expenseRecurrences || []) {
    const id = typeof rawRec.id === "string" ? rawRec.id : "";
    if (!id) continue;
    const normalized = normalizeExpenseRecurrence(id, rawRec);
    if (!normalized) continue;
    const { id: _id, ...rest } = normalized;
    void _id;
    ops.push({
      ref: doc(firestore, "users", uid, "expenseRecurrences", id),
      data: {
        ...rest,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      },
    });
    restoredExpenseRecurrences++;
  }

  let restoredAchievements = 0;
  for (const rawAch of backup.achievements || []) {
    const id = typeof rawAch.id === "string" ? rawAch.id : "";
    if (!id) continue;
    const normalized = normalizeAchievement(id, rawAch);
    if (!normalized) continue;
    const { id: _id, ...rest } = normalized;
    void _id;
    ops.push({
      ref: doc(firestore, "users", uid, "achievements", id),
      data: {
        ...rest,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      },
    });
    restoredAchievements++;
  }

  let restoredMeetingSettings = false;
  if (backup.meetingSettings) {
    const normalizedSettings = normalizeMeetingSettings(
      backup.meetingSettings as Record<string, unknown>
    );
    ops.push({
      ref: doc(firestore, "users", uid, "meetingSettings", "config"),
      data: {
        ...normalizedSettings,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      },
    });
    restoredMeetingSettings = true;
  }

  let restoredMeetings = 0;
  for (const rawMeeting of backup.meetings || []) {
    const id = typeof rawMeeting.id === "string" ? rawMeeting.id : "";
    if (!id) continue;
    const normalized = normalizeMeetingNote(id, rawMeeting);
    if (!normalized) continue;
    const { id: _id, ...rest } = normalized;
    void _id;
    ops.push({
      ref: doc(firestore, "users", uid, "meetings", id),
      data: {
        ...rest,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      },
    });
    restoredMeetings++;
  }

  let restoredCalendarEvents = 0;
  for (const rawCal of backup.calendarEvents || []) {
    const id = typeof rawCal.id === "string" ? rawCal.id : "";
    if (!id) continue;
    const normalized = normalizeCalendarEvent(id, rawCal);
    if (!normalized) continue;
    const { id: _id, ...rest } = normalized;
    void _id;
    ops.push({
      ref: doc(firestore, "users", uid, "calendarEvents", id),
      data: {
        ...rest,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      },
    });
    restoredCalendarEvents++;
  }

  let restoredRestDays = 0;
  for (const rawRest of backup.restDays || []) {
    const id = typeof rawRest.id === "string" ? rawRest.id : "";
    if (!id) continue;
    const normalized = normalizeRestDay(id, rawRest);
    if (!normalized) continue;
    ops.push({
      ref: doc(firestore, "users", uid, "restDays", normalized.date),
      data: { ...normalized },
    });
    restoredRestDays++;
  }

  let restoredYearSummaries = 0;
  for (const rawSummary of backup.yearSummaries || []) {
    const id = typeof rawSummary.id === "string" ? rawSummary.id : "";
    if (!id) continue;
    const normalized = normalizeYearSummary(id, rawSummary);
    if (!normalized) continue;
    ops.push({
      ref: doc(firestore, "users", uid, "yearSummaries", String(normalized.year)),
      data: { ...normalized },
    });
    restoredYearSummaries++;
  }

  let restoredGoals = 0;
  for (const rawGoal of backup.goals || []) {
    const id = typeof rawGoal.id === "string" ? rawGoal.id : "";
    if (!id) continue;
    const normalized = normalizeGoal(id, rawGoal);
    const { id: _id, milestones, ...rest } = normalized;
    void _id;
    ops.push({
      ref: doc(firestore, "users", uid, "goals", id),
      data: {
        ...rest,
        milestones: milestones.map((m) => ({
          id: m.id,
          title: m.title,
          done: m.done,
          ...(m.targetDate ? { targetDate: m.targetDate } : {}),
        })),
      },
    });
    restoredGoals++;
  }

  let restoredWeeklyReviews = 0;
  for (const rawReview of backup.weeklyReviews || []) {
    const id = typeof rawReview.id === "string" ? rawReview.id : "";
    if (!id) continue;
    const normalized = normalizeWeeklyReview(id, rawReview);
    if (!normalized) continue;
    ops.push({
      ref: doc(firestore, "users", uid, "weeklyReviews", normalized.weekKey),
      data: { ...normalized },
    });
    restoredWeeklyReviews++;
  }

  let restoredDayNotes = 0;
  for (const rawNote of backup.dayNotes || []) {
    const id = typeof rawNote.id === "string" ? rawNote.id : "";
    if (!id) continue;
    const normalized = normalizeDayNote(id, rawNote);
    if (!normalized) continue;
    ops.push({
      ref: doc(firestore, "users", uid, "dayNotes", normalized.date),
      data: { ...normalized },
    });
    restoredDayNotes++;
  }

  const BATCH_LIMIT = 400;
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const chunk = ops.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(firestore);
    for (const op of chunk) {
      batch.set(op.ref, op.data, { merge: true });
    }
    await batch.commit();
  }

  return {
    restoredProfile,
    restoredHabits,
    restoredHabitLogs,
    restoredTasks,
    restoredProjects,
    restoredExpenses,
    restoredExpenseRecurrences,
    restoredExpenseSettings,
    restoredAchievements,
    restoredMeetings,
    restoredMeetingSettings,
    restoredCalendarEvents,
    restoredRestDays,
    restoredYearSummaries,
    restoredGoals,
    restoredWeeklyReviews,
    restoredDayNotes,
  };
}
