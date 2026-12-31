import {
  collection,
  doc,
  getDoc,
  getDocs,
  writeBatch,
  Firestore,
} from "firebase/firestore";
import {
  CURRENT_SCHEMA_VERSION,
  Habit,
  HabitLog,
  LegacyDayLog,
  PlannerTask,
  UserProfile,
} from "@/types/tracker";
import { isValidDateKey, toLocalDateKey } from "@/lib/dates";
import {
  isoToLocalDateKey,
  normalizeHabit,
  normalizeHabitLog,
  normalizeLegacyDayLog,
  normalizeProfile,
  normalizeTask,
} from "@/lib/schemas";
import { buildHabitLogDocId } from "@/lib/scoring";

export interface HabitMigrationPreview {
  habitId: string;
  title: string;
  needsUpdate: boolean;
  assumedStartDate: string;
  startDateReason: string;
  assumedArchivedAt: string | null;
  archivedAtReason: string;
  minTarget: number;
  stretchTarget: number;
  nextHabit: Habit;
}

export interface LogMigrationPreview {
  docId: string; // YYYY-MM-DD__habitId
  date: string;
  habitId: string;
  habitTitle: string;
  value: number;
  assumedMinTargetSnapshot: number;
  assumedStretchTargetSnapshot: number;
  targetSnapshotSource: string;
  action: "create" | "skip_existing";
  nextLog: Omit<HabitLog, "id">;
}

export interface TaskMigrationPreview {
  taskId: string;
  title: string;
  needsUpdate: boolean;
  assumedCompletedDate: string | null;
  nextTask: PlannerTask;
}

export interface MigrationDryRunReport {
  generatedAt: string;
  targetSchemaVersion: number;
  profileNeedsUpdate: boolean;
  nextProfile: UserProfile;
  habits: HabitMigrationPreview[];
  logs: LogMigrationPreview[];
  tasks: TaskMigrationPreview[];
  summary: {
    habitsToUpgrade: number;
    logsToCreate: number;
    logsSkippedExisting: number;
    tasksToUpgrade: number;
  };
}

export function buildMigrationDryRunPlan(input: {
  rawProfile: Record<string, unknown> | null;
  rawHabits: Array<{ id: string; data: Record<string, unknown> }>;
  rawLegacyLogs: Array<{ id: string; data: Record<string, unknown> }>;
  existingHabitLogs: Array<{ id: string; data: Record<string, unknown> }>;
  rawTasks: Array<{ id: string; data: Record<string, unknown> }>;
  defaultProfile: UserProfile;
  fallbackTodayKey?: string;
}): MigrationDryRunReport {
  const nowIso = new Date().toISOString();
  const fallbackTodayKey =
    input.fallbackTodayKey || toLocalDateKey(new Date());

  const existingHabitLogIds = new Set(
    input.existingHabitLogs.map((l) => l.id)
  );

  // Parse legacy logs first so we can discover earliest logged date per habit
  const legacyLogs: LegacyDayLog[] = [];
  const earliestLogDateByHabit: Record<string, string> = {};

  for (const rawLog of input.rawLegacyLogs) {
    const normalized = normalizeLegacyDayLog(rawLog.id, rawLog.data);
    if (!normalized) continue;
    legacyLogs.push(normalized);
    for (const habitId of Object.keys(normalized.entries)) {
      const prev = earliestLogDateByHabit[habitId];
      if (!prev || normalized.date < prev) {
        earliestLogDateByHabit[habitId] = normalized.date;
      }
    }
  }

  // Also check any existing V2 habitLogs for earliest log date
  for (const rawV2 of input.existingHabitLogs) {
    const normalized = normalizeHabitLog(rawV2.id, rawV2.data);
    if (!normalized) continue;
    const prev = earliestLogDateByHabit[normalized.habitId];
    if (!prev || normalized.date < prev) {
      earliestLogDateByHabit[normalized.habitId] = normalized.date;
    }
  }

  // Profile preview
  const curProfile = input.rawProfile
    ? normalizeProfile(input.rawProfile, input.defaultProfile)
    : { ...input.defaultProfile };
  const profileNeedsUpdate =
    !input.rawProfile || curProfile.schemaVersion < CURRENT_SCHEMA_VERSION;
  const nextProfile: UserProfile = {
    ...curProfile,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };

  // Habits preview
  const habitById: Record<string, Habit> = {};
  const habitsPreview: HabitMigrationPreview[] = input.rawHabits.map(
    ({ id, data }) => {
      const base = normalizeHabit(id, data, fallbackTodayKey);
      const hasExplicitStart =
        typeof data.startDate === "string" && isValidDateKey(data.startDate);
      const earliestLog = earliestLogDateByHabit[id];
      const createdKey = isoToLocalDateKey(base.createdAt, fallbackTodayKey);

      let assumedStartDate = base.startDate;
      let startDateReason = "kept existing startDate";
      if (!hasExplicitStart) {
        if (earliestLog && earliestLog < createdKey) {
          assumedStartDate = earliestLog;
          startDateReason = `assumed earliest logged date (${earliestLog}) before createdAt (${createdKey})`;
        } else {
          assumedStartDate = createdKey;
          startDateReason = `assumed from createdAt local date (${createdKey})`;
        }
      }

      const hasExplicitArchivedAt =
        "archivedAt" in data &&
        (data.archivedAt === null ||
          (typeof data.archivedAt === "string" &&
            isValidDateKey(data.archivedAt)));
      let assumedArchivedAt = base.archivedAt;
      let archivedAtReason = "kept existing archivedAt";
      if (!hasExplicitArchivedAt) {
        if (base.archived) {
          assumedArchivedAt = isoToLocalDateKey(
            base.updatedAt,
            fallbackTodayKey
          );
          archivedAtReason = `assumed from updatedAt local date (${assumedArchivedAt})`;
        } else {
          assumedArchivedAt = null;
          archivedAtReason = "active habit (null)";
        }
      }

      const nextHabit: Habit = {
        ...base,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        startDate: assumedStartDate,
        archivedAt: assumedArchivedAt,
      };
      habitById[id] = nextHabit;

      const needsUpdate =
        typeof data.schemaVersion !== "number" ||
        data.schemaVersion < CURRENT_SCHEMA_VERSION ||
        !hasExplicitStart ||
        !hasExplicitArchivedAt;

      return {
        habitId: id,
        title: nextHabit.title,
        needsUpdate,
        assumedStartDate,
        startDateReason,
        assumedArchivedAt,
        archivedAtReason,
        minTarget: nextHabit.minTarget,
        stretchTarget: nextHabit.stretchTarget,
        nextHabit,
      };
    }
  );

  // Logs preview
  const logsPreview: LogMigrationPreview[] = [];
  for (const dayLog of legacyLogs) {
    for (const [habitId, entry] of Object.entries(dayLog.entries)) {
      const docId = buildHabitLogDocId(dayLog.date, habitId);
      const habit = habitById[habitId];
      const habitType = habit ? habit.type : "boolean";
      const minSnap = habit ? Math.max(1, habit.minTarget) : 1;
      const stretchSnap = habit
        ? Math.max(minSnap, habit.stretchTarget)
        : 1;
      const targetSnapshotSource = habit
        ? `assumed from current "${habit.title}" targets (min=${minSnap}, stretch=${stretchSnap})`
        : "fallback boolean target (min=1, stretch=1) — habit record missing";

      const numericValue =
        habitType === "boolean"
          ? entry.completed
            ? Math.max(1, entry.value || 1)
            : 0
          : Math.max(0, entry.value);

      const action: "create" | "skip_existing" = existingHabitLogIds.has(docId)
        ? "skip_existing"
        : "create";

      logsPreview.push({
        docId,
        date: dayLog.date,
        habitId,
        habitTitle: habit ? habit.title : habitId,
        value: numericValue,
        assumedMinTargetSnapshot: minSnap,
        assumedStretchTargetSnapshot: stretchSnap,
        targetSnapshotSource,
        action,
        nextLog: {
          schemaVersion: 2,
          habitId,
          date: dayLog.date,
          habitType,
          value: numericValue,
          minTargetSnapshot: minSnap,
          stretchTargetSnapshot: stretchSnap,
          note: entry.note || "",
          updatedAt: entry.updatedAt || dayLog.updatedAt || nowIso,
        },
      });
    }
  }

  logsPreview.sort((a, b) => a.docId.localeCompare(b.docId));

  // Tasks preview
  const tasksPreview: TaskMigrationPreview[] = input.rawTasks.map(
    ({ id, data }) => {
      const next = normalizeTask(id, data, fallbackTodayKey);
      const nextTask: PlannerTask = {
        ...next,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      };
      const needsUpdate =
        typeof data.schemaVersion !== "number" ||
        data.schemaVersion < CURRENT_SCHEMA_VERSION ||
        (next.completed && !data.completedDate);

      return {
        taskId: id,
        title: nextTask.title,
        needsUpdate,
        assumedCompletedDate: nextTask.completedDate,
        nextTask,
      };
    }
  );

  return {
    generatedAt: nowIso,
    targetSchemaVersion: CURRENT_SCHEMA_VERSION,
    profileNeedsUpdate,
    nextProfile,
    habits: habitsPreview,
    logs: logsPreview,
    tasks: tasksPreview,
    summary: {
      habitsToUpgrade: habitsPreview.filter((h) => h.needsUpdate).length,
      logsToCreate: logsPreview.filter((l) => l.action === "create").length,
      logsSkippedExisting: logsPreview.filter(
        (l) => l.action === "skip_existing"
      ).length,
      tasksToUpgrade: tasksPreview.filter((t) => t.needsUpdate).length,
    },
  };
}

export async function generateFirestoreMigrationDryRun(
  firestore: Firestore,
  uid: string,
  defaultProfile: UserProfile
): Promise<MigrationDryRunReport> {
  const [profileSnap, habitsSnap, legacyLogsSnap, habitLogsSnap, tasksSnap] =
    await Promise.all([
      getDoc(doc(firestore, "users", uid)),
      getDocs(collection(firestore, "users", uid, "habits")),
      getDocs(collection(firestore, "users", uid, "logs")),
      getDocs(collection(firestore, "users", uid, "habitLogs")),
      getDocs(collection(firestore, "users", uid, "tasks")),
    ]);

  return buildMigrationDryRunPlan({
    rawProfile: profileSnap.exists()
      ? (profileSnap.data() as Record<string, unknown>)
      : null,
    rawHabits: habitsSnap.docs.map((d) => ({
      id: d.id,
      data: d.data() as Record<string, unknown>,
    })),
    rawLegacyLogs: legacyLogsSnap.docs.map((d) => ({
      id: d.id,
      data: d.data() as Record<string, unknown>,
    })),
    existingHabitLogs: habitLogsSnap.docs.map((d) => ({
      id: d.id,
      data: d.data() as Record<string, unknown>,
    })),
    rawTasks: tasksSnap.docs.map((d) => ({
      id: d.id,
      data: d.data() as Record<string, unknown>,
    })),
    defaultProfile,
  });
}

/**
 * Applies a dry-run migration plan idempotently in Firestore batches.
 * Never writes to or deletes legacy `logs/` documents.
 */
export async function executeMigrationPlan(
  firestore: Firestore,
  uid: string,
  plan: MigrationDryRunReport
): Promise<{
  writtenOps: number;
  skippedLogs: number;
}> {
  const operations: Array<() => { ref: ReturnType<typeof doc>; data: Record<string, unknown>; merge: boolean }> = [];
  const nowIso = new Date().toISOString();

  if (plan.profileNeedsUpdate) {
    operations.push(() => ({
      ref: doc(firestore, "users", uid),
      data: {
        ...plan.nextProfile,
        lastMigratedAt: nowIso,
      },
      merge: true,
    }));
  }

  for (const h of plan.habits) {
    if (!h.needsUpdate) continue;
    const { id: _id, ...rest } = h.nextHabit;
    void _id;
    operations.push(() => ({
      ref: doc(firestore, "users", uid, "habits", h.habitId),
      data: rest,
      merge: true,
    }));
  }

  for (const l of plan.logs) {
    if (l.action !== "create") continue;
    operations.push(() => ({
      ref: doc(firestore, "users", uid, "habitLogs", l.docId),
      data: l.nextLog as unknown as Record<string, unknown>,
      merge: false,
    }));
  }

  for (const t of plan.tasks) {
    if (!t.needsUpdate) continue;
    const { id: _id, ...rest } = t.nextTask;
    void _id;
    operations.push(() => ({
      ref: doc(firestore, "users", uid, "tasks", t.taskId),
      data: rest,
      merge: true,
    }));
  }

  const BATCH_LIMIT = 400;
  for (let i = 0; i < operations.length; i += BATCH_LIMIT) {
    const chunk = operations.slice(i, i + BATCH_LIMIT);
    const batch = writeBatch(firestore);
    for (const op of chunk) {
      const { ref, data, merge } = op();
      if (merge) {
        batch.set(ref, data, { merge: true });
      } else {
        batch.set(ref, data);
      }
    }
    await batch.commit();
  }

  return {
    writtenOps: operations.length,
    skippedLogs: plan.summary.logsSkippedExisting,
  };
}
