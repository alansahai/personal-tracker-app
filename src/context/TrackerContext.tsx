"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
} from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  getDoc,
  query,
  orderBy,
  where,
  runTransaction,
  increment,
  onSnapshotsInSync,
  writeBatch,
} from "firebase/firestore";
import { auth, db, googleProvider, ALLOWED_EMAIL } from "@/lib/firebase";
import {
  Achievement,
  CURRENT_SCHEMA_VERSION,
  CalendarEvent,
  DayNote,
  Expense,
  ExpenseCategory,
  ExpenseRecurrence,
  ExpenseSettings,
  Goal,
  GoogleCalendarStatus,
  Habit,
  HabitLog,
  JournalMood,
  MAX_REST_DAYS_PER_MONTH,
  MeetingCategory,
  MeetingNote,
  MeetingSettings,
  PlannerTask,
  Project,
  ProjectProgressNote,
  RestDay,
  UserProfile,
  WeeklyReview,
  YearSummary,
} from "@/types/tracker";
import {
  deriveAvailableYears,
  getNextRecurringDeadline,
  toLocalDateKey,
} from "@/lib/dates";
import {
  normalizeAchievement,
  normalizeCalendarEvent,
  normalizeDayNote,
  normalizeExpense,
  normalizeExpenseRecurrence,
  normalizeExpenseSettings,
  normalizeGoal,
  normalizeGoogleCalendarStatus,
  normalizeHabit,
  normalizeHabitLog,
  normalizeMeetingNote,
  normalizeMeetingSettings,
  normalizeProfile,
  normalizeProject,
  normalizeRestDay,
  normalizeTask,
  normalizeWeeklyReview,
  normalizeYearSummary,
} from "@/lib/schemas";
import {
  createDefaultGoogleCalendarStatus,
  sortCalendarEvents,
} from "@/lib/calendar-events";
import {
  computeDueRecurringExpenses,
  createDefaultExpenseSettings,
  createExpenseCategory,
  formatInrFromPaise,
} from "@/lib/expenses";
import {
  createDefaultMeetingSettings,
  createMeetingCategory,
  getMeetingCategoryName,
  sortMeetingsNewestFirst,
} from "@/lib/meetings";
import {
  buildHabitLogDocId,
  computeYearSummary,
  HabitLogsByDate,
  RestDaysByDate,
} from "@/lib/scoring";
import {
  BackupImportResult,
  importBackupToFirestore,
  parseAndValidateBackupJson,
} from "@/lib/backup";
import {
  executeMigrationPlan,
  generateFirestoreMigrationDryRun,
  MigrationDryRunReport,
} from "@/lib/migration";

const CURRENT_YEAR = new Date().getFullYear();

const DEFAULT_PROFILE: UserProfile = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  displayName: "Alan S",
  handle: "@alansahai",
  motto:
    "Small daily commits build extraordinary years. Compounding every single day.",
  heatmapTheme: "github-green",
  colorMode: "dark",
  targetYear: CURRENT_YEAR,
  yearSettings: {},
  createdAt: new Date().toISOString(),
};

export type SyncStatus = "synced" | "syncing" | "offline";

export interface UndoActionState {
  label: string;
  undo: () => Promise<void>;
}

interface TrackerContextValue {
  user: User | null;
  authLoading: boolean;
  authError: string | null;
  dataLoading: boolean;
  dataError: string | null;
  clearDataError: () => void;
  syncStatus: SyncStatus;
  undoAction: UndoActionState | null;
  runUndo: () => Promise<void>;
  dismissUndo: () => void;
  selectedYear: number;
  setSelectedYear: (y: number) => void;
  availableYears: number[];
  yearSummaries: Record<number, YearSummary>;
  saveYearSummary: (year: number) => Promise<void>;
  profile: UserProfile;
  habits: Habit[];
  habitLogs: HabitLog[];
  logsByDate: HabitLogsByDate;
  restDays: RestDay[];
  restDaysByDate: RestDaysByDate;
  toggleRestDay: (dateKey: string, reason?: string) => Promise<void>;
  tasks: PlannerTask[];
  projects: Project[];
  expenses: Expense[];
  expenseRecurrences: ExpenseRecurrence[];
  expenseSettings: ExpenseSettings;
  achievements: Achievement[];
  meetings: MeetingNote[];
  meetingSettings: MeetingSettings;
  calendarEvents: CalendarEvent[];
  googleCalendarStatus: GoogleCalendarStatus;
  calendarSyncing: boolean;
  goals: Goal[];
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  addHabit: (
    habit: Omit<
      Habit,
      "id" | "schemaVersion" | "createdAt" | "updatedAt" | "archived" | "archivedAt"
    >
  ) => Promise<void>;
  updateHabit: (id: string, updates: Partial<Habit>) => Promise<void>;
  toggleArchiveHabit: (id: string, archived: boolean) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;
  setHabitLogValue: (
    dateKey: string,
    habit: Habit,
    value: number,
    note?: string
  ) => Promise<void>;
  incrementHabitLogValue: (
    dateKey: string,
    habit: Habit,
    delta: number,
    note?: string
  ) => Promise<void>;
  addTask: (
    task: Omit<
      PlannerTask,
      | "id"
      | "schemaVersion"
      | "createdAt"
      | "completed"
      | "completedAt"
      | "completedDate"
    >
  ) => Promise<void>;
  updateTask: (id: string, updates: Partial<PlannerTask>) => Promise<void>;
  toggleTaskComplete: (id: string, completed: boolean) => Promise<void>;
  snoozeTask: (id: string, snoozedUntil: string | null) => Promise<void>;
  toggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  addProject: (
    project: Omit<
      Project,
      | "id"
      | "schemaVersion"
      | "createdAt"
      | "updatedAt"
      | "archived"
      | "archivedAt"
      | "notes"
    >
  ) => Promise<string | null>;
  updateProject: (id: string, updates: Partial<Project>) => Promise<void>;
  toggleArchiveProject: (id: string, archived: boolean) => Promise<void>;
  addProjectProgressNote: (
    projectId: string,
    note: Omit<ProjectProgressNote, "id" | "createdAt">
  ) => Promise<void>;
  removeProjectProgressNote: (
    projectId: string,
    noteId: string
  ) => Promise<void>;
  addExpense: (
    expense: Omit<
      Expense,
      "id" | "schemaVersion" | "createdAt" | "updatedAt"
    >
  ) => Promise<void>;
  updateExpense: (id: string, updates: Partial<Expense>) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  saveExpenseSettings: (
    settings: Omit<ExpenseSettings, "schemaVersion" | "updatedAt">
  ) => Promise<void>;
  addExpenseCategory: (
    name: string,
    budgetPaise?: number | null
  ) => Promise<ExpenseCategory>;
  addExpenseRecurrence: (
    recurrence: Omit<
      ExpenseRecurrence,
      "id" | "schemaVersion" | "createdAt" | "updatedAt" | "lastGeneratedDate"
    >
  ) => Promise<void>;
  updateExpenseRecurrence: (
    id: string,
    updates: Partial<ExpenseRecurrence>
  ) => Promise<void>;
  deleteExpenseRecurrence: (id: string) => Promise<void>;
  syncRecurringExpenses: (upToDateKey?: string) => Promise<number>;
  addAchievement: (
    achievement: Omit<
      Achievement,
      "id" | "schemaVersion" | "createdAt" | "updatedAt"
    >
  ) => Promise<void>;
  updateAchievement: (
    id: string,
    updates: Partial<Achievement>
  ) => Promise<void>;
  deleteAchievement: (id: string) => Promise<void>;
  addMeetingNote: (
    note: Omit<
      MeetingNote,
      | "id"
      | "schemaVersion"
      | "createdAt"
      | "updatedAt"
      | "archived"
      | "archivedAt"
    >
  ) => Promise<string | null>;
  updateMeetingNote: (id: string, updates: Partial<MeetingNote>) => Promise<void>;
  toggleArchiveMeeting: (id: string, archived: boolean) => Promise<void>;
  deleteMeetingNote: (id: string) => Promise<void>;
  saveMeetingSettings: (
    settings: Omit<MeetingSettings, "schemaVersion" | "updatedAt">
  ) => Promise<void>;
  addMeetingCategory: (name: string) => Promise<MeetingCategory>;
  pushMeetingActionItemToTask: (
    meetingId: string,
    actionItemId: string
  ) => Promise<string | null>;
  connectGoogleCalendar: () => Promise<void>;
  syncGoogleCalendar: (silent?: boolean) => Promise<void>;
  disconnectGoogleCalendar: () => Promise<void>;
  createGoogleCalendarEvent: (input: {
    kind: "event" | "birthday";
    title: string;
    date: string;
    allDay?: boolean;
    startTime?: string | null;
    endTime?: string | null;
    location?: string;
    description?: string;
    reminderMinutesBefore?: number | null;
  }) => Promise<CalendarEvent>;
  addGoal: (
    goal: Omit<Goal, "id" | "schemaVersion" | "createdAt" | "updatedAt" | "completed">
  ) => Promise<void>;
  updateGoal: (id: string, updates: Partial<Goal>) => Promise<void>;
  toggleGoalMilestone: (goalId: string, milestoneId: string) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  weeklyReviews: Record<string, WeeklyReview>;
  saveWeeklyReview: (review: Omit<WeeklyReview, "updatedAt">) => Promise<void>;
  dayNotes: Record<string, DayNote>;
  saveDayNote: (
    dateKey: string,
    note: string,
    mood: JournalMood | null,
    extra?: {
      title?: string;
      tags?: string[];
      prompt?: string;
      clearAll?: boolean;
    }
  ) => Promise<void>;
  runMigrationDryRun: () => Promise<MigrationDryRunReport>;
  applyMigration: (
    plan: MigrationDryRunReport
  ) => Promise<{ writtenOps: number; skippedLogs: number }>;
  importBackupJson: (rawJson: string) => Promise<BackupImportResult>;
}

const TrackerContext = createContext<TrackerContextValue | null>(null);

function getUserEmail(u: User): string {
  return (u.email || u.providerData?.[0]?.email || "").trim().toLowerCase();
}

function isAuthorizedUser(u: User | null): boolean {
  if (!u) return false;
  return getUserEmail(u) === ALLOWED_EMAIL && u.emailVerified === true;
}

function formatFirestoreError(err: unknown): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code: unknown }).code)
      : "";
  if (code === "permission-denied") {
    return "Firestore permission denied. Verify you signed in with Google (verified email) and published the latest firestore.rules.";
  }
  if (code === "unavailable") {
    return "Firestore is currently offline or unreachable. Changes will sync once reconnected.";
  }
  return err instanceof Error ? err.message : "Database operation failed.";
}

export function TrackerProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [selectedYear, setSelectedYear] = useState<number>(CURRENT_YEAR);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [habitLogs, setHabitLogs] = useState<HabitLog[]>([]);
  const [restDays, setRestDays] = useState<RestDay[]>([]);
  const [yearSummaries, setYearSummaries] = useState<Record<number, YearSummary>>({});
  const [tasks, setTasks] = useState<PlannerTask[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [expenseRecurrences, setExpenseRecurrences] = useState<ExpenseRecurrence[]>([]);
  const [expenseSettings, setExpenseSettings] = useState<ExpenseSettings>(() =>
    createDefaultExpenseSettings()
  );
  const [expensesReady, setExpensesReady] = useState(false);
  const [recurrencesReady, setRecurrencesReady] = useState(false);
  const recurringSyncInFlightRef = useRef(false);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [meetings, setMeetings] = useState<MeetingNote[]>([]);
  const [meetingSettings, setMeetingSettings] = useState<MeetingSettings>(() =>
    createDefaultMeetingSettings()
  );
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [googleCalendarStatus, setGoogleCalendarStatus] =
    useState<GoogleCalendarStatus>(() => createDefaultGoogleCalendarStatus());
  const [calendarSyncing, setCalendarSyncing] = useState(false);
  const calendarSyncInFlightRef = useRef(false);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [weeklyReviews, setWeeklyReviews] = useState<Record<string, WeeklyReview>>({});
  const [dayNotes, setDayNotes] = useState<Record<string, DayNote>>({});
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [hasPendingWrites, setHasPendingWrites] = useState<boolean>(false);
  const [undoAction, setUndoAction] = useState<UndoActionState | null>(null);

  const clearDataError = useCallback(() => setDataError(null), []);

  const restDaysByDate = useMemo<RestDaysByDate>(() => {
    const map: RestDaysByDate = {};
    for (const r of restDays) {
      map[r.date] = r;
    }
    return map;
  }, [restDays]);

  const syncStatus: SyncStatus = !isOnline
    ? "offline"
    : hasPendingWrites
    ? "syncing"
    : "synced";

  const pushUndo = useCallback((action: UndoActionState) => {
    setUndoAction(action);
  }, []);

  const dismissUndo = useCallback(() => setUndoAction(null), []);

  const runUndo = useCallback(async () => {
    if (!undoAction) return;
    const fn = undoAction.undo;
    setUndoAction(null);
    await fn();
  }, [undoAction]);

  // Auto-expire undo toast after 8 seconds
  useEffect(() => {
    if (!undoAction) return;
    const timer = setTimeout(() => setUndoAction(null), 8000);
    return () => clearTimeout(timer);
  }, [undoAction]);

  // Online / Offline connectivity listener
  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const availableYears = useMemo(() => {
    const dateKeys: string[] = [
      ...habits.map((h) => h.startDate),
      ...habitLogs.map((l) => l.date),
      ...tasks.map((t) => t.deadline),
      ...projects.map((p) => p.startDate),
      ...projects.map((p) => p.deadline || "").filter(Boolean),
      ...expenses.map((e) => e.date),
      ...Object.keys(dayNotes),
      ...achievements.map((a) => a.date),
    ];
    const configuredYears = Object.keys(profile.yearSettings || {})
      .map(Number)
      .filter((n) => !Number.isNaN(n));
    return deriveAvailableYears({
      currentYear: new Date().getFullYear(),
      targetYear: profile.targetYear,
      dateKeys,
      summaryYears: Object.keys(yearSummaries).map(Number),
      configuredYears: [
        ...configuredYears,
        ...goals.map((g) => g.year),
        selectedYear,
      ],
    });
  }, [
    habits,
    habitLogs,
    tasks,
    projects,
    expenses,
    dayNotes,
    achievements,
    goals,
    profile.targetYear,
    profile.yearSettings,
    yearSummaries,
    selectedYear,
  ]);

  const logsByDate = useMemo<HabitLogsByDate>(() => {
    const map: HabitLogsByDate = {};
    for (const log of habitLogs) {
      if (!map[log.date]) map[log.date] = {};
      map[log.date][log.habitId] = log;
    }
    return map;
  }, [habitLogs]);

  // Apply color-scheme to :root
  useEffect(() => {
    const root = document.documentElement;
    if (profile.colorMode === "system") {
      root.removeAttribute("data-theme");
    } else {
      root.setAttribute("data-theme", profile.colorMode);
    }
  }, [profile.colorMode]);

  // Register PWA service worker with immediate update check & reload on controllerchange
  // so stale cached tabs never continue attempting writes to legacy logs/.
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    let reloaded = false;
    const onControllerChange = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange
    );

    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});

    return () => {
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange
      );
    };
  }, []);

  // Handle redirect auth + auth state listener (Google-only, emailVerified required)
  useEffect(() => {
    let active = true;
    let redirectDone = false;
    let latestUser: User | null | undefined = undefined;

    const finalize = async (u: User | null) => {
      if (!active) return;
      if (u && !isAuthorizedUser(u)) {
        const reason =
          getUserEmail(u) !== ALLOWED_EMAIL
            ? `Access denied. Only ${ALLOWED_EMAIL} is authorized to access this tracker.`
            : "Access denied. A verified Google account email is required.";
        await firebaseSignOut(auth);
        if (!active) return;
        setUser(null);
        setAuthError(reason);
        setAuthLoading(false);
        return;
      }
      setUser(u);
      if (redirectDone) {
        setAuthLoading(false);
      }
    };

    getRedirectResult(auth)
      .then(async (res) => {
        if (!active) return;
        if (res?.user) {
          if (!isAuthorizedUser(res.user)) {
            await firebaseSignOut(auth);
            setUser(null);
            setAuthError(
              `Access denied. Only verified ${ALLOWED_EMAIL} is authorized.`
            );
          } else {
            setUser(res.user);
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : "Sign-in failed.";
        setAuthError(msg.replace("Firebase: ", ""));
      })
      .finally(() => {
        if (!active) return;
        redirectDone = true;
        if (latestUser !== undefined) {
          setAuthLoading(false);
        }
      });

    const unsub = onAuthStateChanged(auth, (u) => {
      latestUser = u;
      finalize(u);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Seed initial user profile & "No Junk Food Today" habit deterministically on brand-new user
  const ensureInitialSeed = useCallback(async (uid: string) => {
    try {
      const userRef = doc(db, "users", uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        const now = new Date().toISOString();
        const todayKey = toLocalDateKey(new Date());
        await setDoc(
          userRef,
          {
            ...DEFAULT_PROFILE,
            schemaVersion: CURRENT_SCHEMA_VERSION,
            createdAt: now,
          },
          { merge: true }
        );
        const seedHabitRef = doc(
          db,
          "users",
          uid,
          "habits",
          "no-junk-food-today"
        );
        await setDoc(
          seedHabitRef,
          {
            schemaVersion: CURRENT_SCHEMA_VERSION,
            title: "No Junk Food Today",
            description: "Stay clean on nutrition — zero processed junk food.",
            type: "boolean",
            unit: "day",
            minTarget: 1,
            stretchTarget: 1,
            startDate: todayKey,
            pinned: true,
            archived: false,
            archivedAt: null,
            createdAt: now,
            updatedAt: now,
          },
          { merge: true }
        );
      }
    } catch (err) {
      setDataError(formatFirestoreError(err));
    }
  }, []);

  // Core user/habits/tasks/restDays/yearSummaries listeners (independent of selectedYear)
  useEffect(() => {
    if (!user) {
      setHabits([]);
      setHabitLogs([]);
      setRestDays([]);
      setYearSummaries({});
      setTasks([]);
      setProjects([]);
      setExpenses([]);
      setExpenseRecurrences([]);
      setExpenseSettings(createDefaultExpenseSettings());
      setExpensesReady(false);
      setRecurrencesReady(false);
      setAchievements([]);
      setMeetings([]);
      setMeetingSettings(createDefaultMeetingSettings());
      setCalendarEvents([]);
      setGoogleCalendarStatus(createDefaultGoogleCalendarStatus());
      setGoals([]);
      setWeeklyReviews({});
      setDayNotes({});
      setHasPendingWrites(false);
      setDataError(null);
      return;
    }

    setDataLoading(true);
    setDataError(null);
    const uid = user.uid;

    ensureInitialSeed(uid);

    const handleSnapError = (err: unknown) => {
      setDataError(formatFirestoreError(err));
      setDataLoading(false);
    };

    const unsubSync = onSnapshotsInSync(db, () => {
      setHasPendingWrites(false);
    });

    const unsubProfile = onSnapshot(
      doc(db, "users", uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(
            normalizeProfile(
              snap.data() as Record<string, unknown>,
              DEFAULT_PROFILE
            )
          );
        }
        setDataLoading(false);
      },
      handleSnapError
    );

    const unsubHabits = onSnapshot(
      query(collection(db, "users", uid, "habits"), orderBy("createdAt", "asc")),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        const list: Habit[] = snap.docs.map((d) =>
          normalizeHabit(d.id, d.data() as Record<string, unknown>)
        );
        setHabits(list);
      },
      handleSnapError
    );

    const unsubRestDays = onSnapshot(
      collection(db, "users", uid, "restDays"),
      (snap) => {
        const list: RestDay[] = [];
        for (const d of snap.docs) {
          const parsed = normalizeRestDay(
            d.id,
            d.data() as Record<string, unknown>
          );
          if (parsed) list.push(parsed);
        }
        setRestDays(list);
      },
      handleSnapError
    );

    const unsubSummaries = onSnapshot(
      collection(db, "users", uid, "yearSummaries"),
      (snap) => {
        const map: Record<number, YearSummary> = {};
        for (const d of snap.docs) {
          const parsed = normalizeYearSummary(
            d.id,
            d.data() as Record<string, unknown>
          );
          if (parsed) map[parsed.year] = parsed;
        }
        setYearSummaries(map);
      },
      handleSnapError
    );

    const unsubTasks = onSnapshot(
      query(collection(db, "users", uid, "tasks"), orderBy("deadline", "asc")),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        const list: PlannerTask[] = snap.docs.map((d) =>
          normalizeTask(d.id, d.data() as Record<string, unknown>)
        );
        setTasks(list);
      },
      handleSnapError
    );

    const unsubProjects = onSnapshot(
      query(collection(db, "users", uid, "projects"), orderBy("createdAt", "desc")),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        const list: Project[] = snap.docs.map((d) =>
          normalizeProject(d.id, d.data() as Record<string, unknown>)
        );
        setProjects(list);
      },
      handleSnapError
    );

    const unsubExpenses = onSnapshot(
      query(collection(db, "users", uid, "expenses"), orderBy("date", "desc")),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        const list: Expense[] = [];
        for (const d of snap.docs) {
          const parsed = normalizeExpense(
            d.id,
            d.data() as Record<string, unknown>
          );
          if (parsed) list.push(parsed);
        }
        setExpenses(list);
        setExpensesReady(true);
      },
      handleSnapError
    );

    const unsubExpenseRecurrences = onSnapshot(
      collection(db, "users", uid, "expenseRecurrences"),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        const list: ExpenseRecurrence[] = [];
        for (const d of snap.docs) {
          const parsed = normalizeExpenseRecurrence(
            d.id,
            d.data() as Record<string, unknown>
          );
          if (parsed) list.push(parsed);
        }
        setExpenseRecurrences(list);
        setRecurrencesReady(true);
      },
      handleSnapError
    );

    const unsubExpenseSettings = onSnapshot(
      doc(db, "users", uid, "expenseSettings", "config"),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        if (snap.exists()) {
          setExpenseSettings(
            normalizeExpenseSettings(snap.data() as Record<string, unknown>)
          );
        } else {
          setExpenseSettings(createDefaultExpenseSettings());
        }
      },
      handleSnapError
    );

    const unsubGoals = onSnapshot(
      query(collection(db, "users", uid, "goals"), orderBy("year", "asc")),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        const list: Goal[] = snap.docs.map((d) =>
          normalizeGoal(d.id, d.data() as Record<string, unknown>)
        );
        setGoals(list);
      },
      handleSnapError
    );

    const unsubWeeklyReviews = onSnapshot(
      collection(db, "users", uid, "weeklyReviews"),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        const map: Record<string, WeeklyReview> = {};
        for (const d of snap.docs) {
          const parsed = normalizeWeeklyReview(
            d.id,
            d.data() as Record<string, unknown>
          );
          if (parsed) map[parsed.weekKey] = parsed;
        }
        setWeeklyReviews(map);
      },
      handleSnapError
    );

    const unsubDayNotes = onSnapshot(
      collection(db, "users", uid, "dayNotes"),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        const map: Record<string, DayNote> = {};
        for (const d of snap.docs) {
          const parsed = normalizeDayNote(
            d.id,
            d.data() as Record<string, unknown>
          );
          if (parsed) map[parsed.date] = parsed;
        }
        setDayNotes(map);
      },
      handleSnapError
    );

    const unsubAchievements = onSnapshot(
      query(collection(db, "users", uid, "achievements"), orderBy("date", "desc")),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        const list: Achievement[] = [];
        for (const d of snap.docs) {
          const parsed = normalizeAchievement(
            d.id,
            d.data() as Record<string, unknown>
          );
          if (parsed) list.push(parsed);
        }
        setAchievements(list);
      },
      handleSnapError
    );

    const unsubMeetings = onSnapshot(
      query(collection(db, "users", uid, "meetings"), orderBy("date", "desc")),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        const list: MeetingNote[] = [];
        for (const d of snap.docs) {
          const parsed = normalizeMeetingNote(
            d.id,
            d.data() as Record<string, unknown>
          );
          if (parsed) list.push(parsed);
        }
        setMeetings(sortMeetingsNewestFirst(list));
      },
      handleSnapError
    );

    const unsubMeetingSettings = onSnapshot(
      doc(db, "users", uid, "meetingSettings", "config"),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        if (snap.exists()) {
          setMeetingSettings(
            normalizeMeetingSettings(snap.data() as Record<string, unknown>)
          );
        } else {
          setMeetingSettings(createDefaultMeetingSettings());
        }
      },
      handleSnapError
    );

    const unsubCalendarEvents = onSnapshot(
      query(
        collection(db, "users", uid, "calendarEvents"),
        orderBy("startDate", "asc")
      ),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        const list: CalendarEvent[] = [];
        for (const d of snap.docs) {
          const parsed = normalizeCalendarEvent(
            d.id,
            d.data() as Record<string, unknown>
          );
          if (parsed) list.push(parsed);
        }
        setCalendarEvents(sortCalendarEvents(list));
      },
      handleSnapError
    );

    const unsubCalendarMeta = onSnapshot(
      doc(db, "users", uid, "calendarMeta", "googleCalendar"),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        setGoogleCalendarStatus(
          snap.exists()
            ? normalizeGoogleCalendarStatus(snap.data() as Record<string, unknown>)
            : createDefaultGoogleCalendarStatus()
        );
      },
      handleSnapError
    );

    return () => {
      unsubSync();
      unsubProfile();
      unsubHabits();
      unsubRestDays();
      unsubSummaries();
      unsubTasks();
      unsubProjects();
      unsubExpenses();
      unsubExpenseRecurrences();
      unsubExpenseSettings();
      unsubGoals();
      unsubWeeklyReviews();
      unsubDayNotes();
      unsubAchievements();
      unsubMeetings();
      unsubMeetingSettings();
      unsubCalendarEvents();
      unsubCalendarMeta();
    };
  }, [user, ensureInitialSeed]);

  // Year-scoped habitLogs listener to bound Firestore reads across multi-year usage
  // Includes December of selectedYear - 1 so New Year's streaks compute accurately.
  useEffect(() => {
    if (!user) return;
    const uid = user.uid;
    const startBound = `${selectedYear - 1}-12-01`;
    const endBound = `${selectedYear}-12-31`;

    const unsubHabitLogs = onSnapshot(
      query(
        collection(db, "users", uid, "habitLogs"),
        where("date", ">=", startBound),
        where("date", "<=", endBound)
      ),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) setHasPendingWrites(true);
        const list: HabitLog[] = [];
        for (const d of snap.docs) {
          const parsed = normalizeHabitLog(
            d.id,
            d.data() as Record<string, unknown>
          );
          if (parsed) list.push(parsed);
        }
        setHabitLogs(list);
      },
      (err) => {
        setDataError(formatFirestoreError(err));
      }
    );

    return () => {
      unsubHabitLogs();
    };
  }, [user, selectedYear]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    if (typeof window === "undefined" || typeof window.open !== "function") {
      await signInWithRedirect(auth, googleProvider);
      return;
    }
    try {
      const res = await signInWithPopup(auth, googleProvider);
      if (!isAuthorizedUser(res.user)) {
        await firebaseSignOut(auth);
        throw new Error(
          `Access denied. Only verified ${ALLOWED_EMAIL} is authorized to access this tracker.`
        );
      }
    } catch (err: unknown) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code: unknown }).code)
          : "";
      const isWindowOpenError =
        err instanceof TypeError && err.message.toLowerCase().includes("open");
      if (code === "auth/popup-blocked" || isWindowOpenError) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw err;
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
  };

  const runWrite = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    try {
      setDataError(null);
      return await fn();
    } catch (err) {
      const msg = formatFirestoreError(err);
      setDataError(msg);
      throw new Error(msg);
    }
  }, []);

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!user) return;
    await runWrite(() =>
      setDoc(
        doc(db, "users", user.uid),
        {
          ...updates,
          schemaVersion: CURRENT_SCHEMA_VERSION,
        },
        { merge: true }
      )
    );
  };

  const addHabit = async (
    habit: Omit<
      Habit,
      "id" | "schemaVersion" | "createdAt" | "updatedAt" | "archived" | "archivedAt"
    >
  ) => {
    if (!user) return;
    const now = new Date().toISOString();
    await runWrite(async () => {
      await addDoc(collection(db, "users", user.uid, "habits"), {
        ...habit,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        archived: false,
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      });
    });
  };

  const updateHabit = async (id: string, updates: Partial<Habit>) => {
    if (!user) return;
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "habits", id), {
        ...updates,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        updatedAt: new Date().toISOString(),
      })
    );
  };

  const toggleArchiveHabit = async (id: string, archived: boolean) => {
    if (!user) return;
    const payload: {
      schemaVersion: number;
      archived: boolean;
      archivedAt: string | null;
      updatedAt: string;
      pinned?: boolean;
    } = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      archived,
      archivedAt: archived ? toLocalDateKey(new Date()) : null,
      updatedAt: new Date().toISOString(),
    };
    if (archived) {
      payload.pinned = false;
    }
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "habits", id), payload)
    );
  };

  const deleteHabit = async (id: string) => {
    if (!user) return;
    const snapshot = habits.find((h) => h.id === id);
    await runWrite(() => deleteDoc(doc(db, "users", user.uid, "habits", id)));
    if (snapshot) {
      const { id: _ignored, ...rest } = snapshot;
      void _ignored;
      pushUndo({
        label: `Deleted habit "${snapshot.title}"`,
        undo: () =>
          runWrite(() =>
            setDoc(doc(db, "users", user.uid, "habits", id), rest)
          ),
      });
    }
  };

  /**
   * Sets a habit log's value for `dateKey` atomically via Firestore transaction,
   * snapshotting `minTarget` and `stretchTarget` without storing a separate `completed` field.
   */
  const setHabitLogValue = async (
    dateKey: string,
    habit: Habit,
    value: number,
    note?: string
  ) => {
    if (!user) return;
    const key = dateKey || toLocalDateKey(new Date());
    const docId = buildHabitLogDocId(key, habit.id);
    const logRef = doc(db, "users", user.uid, "habitLogs", docId);
    const now = new Date().toISOString();
    const safeValue = Math.max(0, value);
    const minSnap = Math.max(1, habit.minTarget);
    const stretchSnap = Math.max(minSnap, habit.stretchTarget);

    await runWrite(() =>
      runTransaction(db, async (tx) => {
        const snap = await tx.get(logRef);
        const existingNote =
          snap.exists() && typeof snap.data().note === "string"
            ? snap.data().note
            : "";
        tx.set(logRef, {
          schemaVersion: 2,
          habitId: habit.id,
          date: key,
          habitType: habit.type,
          value: safeValue,
          minTargetSnapshot: minSnap,
          stretchTargetSnapshot: stretchSnap,
          note: note !== undefined ? note : existingNote,
          updatedAt: now,
        });
      })
    );
  };

  /**
   * Atomically increments a habit log's numeric value across concurrent devices
   * using Firestore `increment(delta)` without ever touching a separate `completed` field.
   */
  const incrementHabitLogValue = async (
    dateKey: string,
    habit: Habit,
    delta: number,
    note?: string
  ) => {
    if (!user || delta <= 0) return;
    const key = dateKey || toLocalDateKey(new Date());
    const docId = buildHabitLogDocId(key, habit.id);
    const logRef = doc(db, "users", user.uid, "habitLogs", docId);
    const now = new Date().toISOString();
    const minSnap = Math.max(1, habit.minTarget);
    const stretchSnap = Math.max(minSnap, habit.stretchTarget);

    await runWrite(() =>
      setDoc(
        logRef,
        {
          schemaVersion: 2,
          habitId: habit.id,
          date: key,
          habitType: habit.type,
          value: increment(delta),
          minTargetSnapshot: minSnap,
          stretchTargetSnapshot: stretchSnap,
          ...(note !== undefined ? { note } : {}),
          updatedAt: now,
        },
        { merge: true }
      )
    );
  };

  const callTaskCalendarSync = async (
    action: "upsert" | "delete",
    taskSnapshot: PlannerTask
  ): Promise<{ googleEventId: string | null; googleCalendarId: string | null } | null> => {
    if (!user || !isOnline) return null;
    try {
      const idToken = await user.getIdToken();
      const res = await fetch("/api/gcal/task-sync", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${idToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action, task: taskSnapshot }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        googleEventId?: string | null;
        googleCalendarId?: string | null;
        error?: string;
      };
      if (!res.ok) {
        if (json.error) setDataError(json.error);
        return null;
      }
      return {
        googleEventId: json.googleEventId ?? null,
        googleCalendarId: json.googleCalendarId ?? null,
      };
    } catch {
      return null;
    }
  };

  const addTask = async (
    task: Omit<
      PlannerTask,
      | "id"
      | "schemaVersion"
      | "createdAt"
      | "completed"
      | "completedAt"
      | "completedDate"
    >
  ) => {
    if (!user) return;
    const nowIso = new Date().toISOString();
    const docPayload = {
      ...task,
      projectId: task.projectId ?? null,
      isReminder: Boolean(task.isReminder),
      reminderMinutesBefore:
        task.isReminder && typeof task.reminderMinutesBefore === "number"
          ? task.reminderMinutesBefore
          : task.isReminder
          ? 30
          : null,
      syncToGoogleCalendar: Boolean(task.syncToGoogleCalendar),
      googleEventId: task.googleEventId ?? null,
      googleCalendarId: task.googleCalendarId ?? null,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      completed: false,
      completedAt: null,
      completedDate: null,
      createdAt: nowIso,
    };

    let newTaskId = "";
    await runWrite(async () => {
      const createdRef = await addDoc(
        collection(db, "users", user.uid, "tasks"),
        docPayload
      );
      newTaskId = createdRef.id;
    });

    if (docPayload.syncToGoogleCalendar && newTaskId) {
      const synced = await callTaskCalendarSync("upsert", {
        ...docPayload,
        id: newTaskId,
      });
      if (synced?.googleEventId) {
        await runWrite(() =>
          updateDoc(doc(db, "users", user.uid, "tasks", newTaskId), {
            googleEventId: synced.googleEventId,
            googleCalendarId: synced.googleCalendarId,
          })
        ).catch(() => {});
      }
    }
  };

  const updateTask = async (id: string, updates: Partial<PlannerTask>) => {
    if (!user) return;
    const existing = tasks.find((t) => t.id === id);
    const payload: Record<string, unknown> = {
      ...updates,
      schemaVersion: CURRENT_SCHEMA_VERSION,
    };
    if ("projectId" in payload) {
      payload.projectId = payload.projectId ?? null;
    }
    if ("isReminder" in payload) {
      payload.isReminder = Boolean(payload.isReminder);
    }
    if ("reminderMinutesBefore" in payload) {
      payload.reminderMinutesBefore = payload.reminderMinutesBefore ?? null;
    }
    if ("syncToGoogleCalendar" in payload) {
      payload.syncToGoogleCalendar = Boolean(payload.syncToGoogleCalendar);
    }
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "tasks", id), payload)
    );

    if (!existing) return;
    const nextMerged: PlannerTask = {
      ...existing,
      ...updates,
      id,
      syncToGoogleCalendar:
        updates.syncToGoogleCalendar ?? existing.syncToGoogleCalendar ?? false,
    };

    if (
      updates.syncToGoogleCalendar === false &&
      existing.googleEventId
    ) {
      await callTaskCalendarSync("delete", existing);
      await runWrite(() =>
        updateDoc(doc(db, "users", user.uid, "tasks", id), {
          syncToGoogleCalendar: false,
          googleEventId: null,
          googleCalendarId: null,
        })
      ).catch(() => {});
    } else if (nextMerged.syncToGoogleCalendar) {
      const synced = await callTaskCalendarSync("upsert", nextMerged);
      if (
        synced?.googleEventId &&
        (synced.googleEventId !== existing.googleEventId ||
          synced.googleCalendarId !== existing.googleCalendarId)
      ) {
        await runWrite(() =>
          updateDoc(doc(db, "users", user.uid, "tasks", id), {
            googleEventId: synced.googleEventId,
            googleCalendarId: synced.googleCalendarId,
          })
        ).catch(() => {});
      }
    }
  };

  const toggleRestDay = async (dateKey: string, reason = "Planned rest") => {
    if (!user) return;
    const existing = restDaysByDate[dateKey];
    const ref = doc(db, "users", user.uid, "restDays", dateKey);
    if (existing) {
      await runWrite(() => deleteDoc(ref));
      pushUndo({
        label: `Removed rest day (${dateKey})`,
        undo: () => runWrite(() => setDoc(ref, existing)),
      });
      return;
    }

    const monthPrefix = dateKey.slice(0, 7);
    const usedThisMonth = restDays.filter((r) =>
      r.date.startsWith(monthPrefix)
    ).length;
    if (usedThisMonth >= MAX_REST_DAYS_PER_MONTH) {
      const msg = `Rest day limit reached: max ${MAX_REST_DAYS_PER_MONTH} rest days per month.`;
      setDataError(msg);
      throw new Error(msg);
    }

    const payload: RestDay = {
      date: dateKey,
      reason: reason.trim() || "Planned rest",
      createdAt: new Date().toISOString(),
    };
    await runWrite(() => setDoc(ref, payload));
    pushUndo({
      label: `Marked ${dateKey} as rest day`,
      undo: () => runWrite(() => deleteDoc(ref)),
    });
  };

  const toggleTaskComplete = async (id: string, completed: boolean) => {
    if (!user) return;
    const existing = tasks.find((t) => t.id === id);
    const prevCompleted = existing?.completed ?? !completed;
    const prevCompletedAt = existing?.completedAt ?? null;
    const prevCompletedDate = existing?.completedDate ?? null;

    let spawnedDocId: string | null = null;
    const nowIso = new Date().toISOString();
    const todayKey = toLocalDateKey(new Date());

    await runWrite(async () => {
      await updateDoc(doc(db, "users", user.uid, "tasks", id), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        completed,
        completedAt: completed ? nowIso : null,
        completedDate: completed ? todayKey : null,
      });

      if (
        completed &&
        existing?.recurrence &&
        existing.recurrence !== "none"
      ) {
        const nextDeadline = getNextRecurringDeadline(
          existing.deadline,
          existing.recurrence
        );
        const resetSubtasks = (existing.subtasks || []).map((s) => ({
          ...s,
          done: false,
        }));
        const createdRef = await addDoc(
          collection(db, "users", user.uid, "tasks"),
          {
            schemaVersion: CURRENT_SCHEMA_VERSION,
            title: existing.title,
            description: existing.description,
            priority: existing.priority,
            tag: existing.tag,
            deadline: nextDeadline,
            projectId: existing.projectId ?? null,
            isReminder: Boolean(existing.isReminder),
            reminderMinutesBefore: existing.reminderMinutesBefore ?? null,
            recurrence: existing.recurrence,
            snoozedUntil: null,
            subtasks: resetSubtasks,
            completed: false,
            completedAt: null,
            completedDate: null,
            createdAt: nowIso,
          }
        );
        spawnedDocId = createdRef.id;
      }
    });

    if (existing && (existing.syncToGoogleCalendar || existing.googleEventId)) {
      void callTaskCalendarSync("upsert", { ...existing, completed });
    }

    pushUndo({
      label: completed
        ? `Completed "${existing?.title || "task"}"`
        : `Reopened "${existing?.title || "task"}"`,
      undo: async () => {
        await runWrite(async () => {
          await updateDoc(doc(db, "users", user.uid, "tasks", id), {
            schemaVersion: CURRENT_SCHEMA_VERSION,
            completed: prevCompleted,
            completedAt: prevCompletedAt,
            completedDate: prevCompletedDate,
          });
          if (spawnedDocId) {
            await deleteDoc(doc(db, "users", user.uid, "tasks", spawnedDocId));
          }
        });
      },
    });
  };

  const snoozeTask = async (id: string, snoozedUntil: string | null) => {
    if (!user) return;
    const existing = tasks.find((t) => t.id === id);
    const prevSnoozed = existing?.snoozedUntil ?? null;
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "tasks", id), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        snoozedUntil,
      })
    );
    pushUndo({
      label: snoozedUntil
        ? `Snoozed "${existing?.title || "task"}" until ${snoozedUntil}`
        : `Cleared snooze for "${existing?.title || "task"}"`,
      undo: () =>
        runWrite(() =>
          updateDoc(doc(db, "users", user.uid, "tasks", id), {
            schemaVersion: CURRENT_SCHEMA_VERSION,
            snoozedUntil: prevSnoozed,
          })
        ),
    });
  };

  const toggleSubtask = async (taskId: string, subtaskId: string) => {
    if (!user) return;
    const existing = tasks.find((t) => t.id === taskId);
    if (!existing) return;
    const nextSubtasks = (existing.subtasks || []).map((st) =>
      st.id === subtaskId ? { ...st, done: !st.done } : st
    );
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "tasks", taskId), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        subtasks: nextSubtasks,
      })
    );
  };

  const deleteTask = async (id: string) => {
    if (!user) return;
    const snapshot = tasks.find((t) => t.id === id);
    await runWrite(() => deleteDoc(doc(db, "users", user.uid, "tasks", id)));
    if (snapshot?.googleEventId) {
      void callTaskCalendarSync("delete", snapshot);
    }
    if (snapshot) {
      const { id: _ignored, ...rest } = snapshot;
      void _ignored;
      pushUndo({
        label: `Deleted "${snapshot.title}"`,
        undo: () =>
          runWrite(() =>
            setDoc(doc(db, "users", user.uid, "tasks", id), rest)
          ),
      });
    }
  };

  const saveYearSummary = async (year: number) => {
    if (!user) return;
    const summary = computeYearSummary(year, habits, logsByDate);
    await runWrite(() =>
      setDoc(doc(db, "users", user.uid, "yearSummaries", String(year)), summary)
    );
  };

  const addProject = async (
    project: Omit<
      Project,
      | "id"
      | "schemaVersion"
      | "createdAt"
      | "updatedAt"
      | "archived"
      | "archivedAt"
      | "notes"
    >
  ): Promise<string | null> => {
    if (!user) return null;
    const now = new Date().toISOString();
    const docRef = await runWrite(() =>
      addDoc(collection(db, "users", user.uid, "projects"), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        name: project.name,
        description: project.description,
        status: project.status,
        startDate: project.startDate,
        deadline: project.deadline ?? null,
        links: project.links,
        notes: [],
        archived: false,
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      })
    );
    return docRef.id;
  };

  const updateProject = async (id: string, updates: Partial<Project>) => {
    if (!user) return;
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "projects", id), {
        ...updates,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        updatedAt: new Date().toISOString(),
      })
    );
  };

  const toggleArchiveProject = async (id: string, archived: boolean) => {
    if (!user) return;
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "projects", id), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        archived,
        archivedAt: archived ? toLocalDateKey(new Date()) : null,
        updatedAt: new Date().toISOString(),
      })
    );
  };

  const addProjectProgressNote = async (
    projectId: string,
    note: Omit<ProjectProgressNote, "id" | "createdAt">
  ) => {
    if (!user) return;
    const now = new Date().toISOString();
    const project = projects.find((p) => p.id === projectId);
    if (!project) return;
    const nextNote: ProjectProgressNote = {
      id: `pnote_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: note.date,
      summary: note.summary.trim(),
      blocker: note.blocker.trim(),
      createdAt: now,
    };
    const nextNotes = [nextNote, ...project.notes].slice(0, 100);
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "projects", projectId), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        notes: nextNotes,
        updatedAt: now,
      })
    );
  };

  const removeProjectProgressNote = async (
    projectId: string,
    noteId: string
  ) => {
    if (!user) return;
    const project = projects.find((p) => p.id === projectId);
    if (!project) return;
    const target = project.notes.find((n) => n.id === noteId);
    const nextNotes = project.notes.filter((n) => n.id !== noteId);
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "projects", projectId), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        notes: nextNotes,
        updatedAt: new Date().toISOString(),
      })
    );
    if (target) {
      pushUndo({
        label: "Removed project progress note",
        undo: () =>
          runWrite(() => {
            const latest = projects.find((p) => p.id === projectId);
            const restored = latest
              ? [target, ...latest.notes.filter((n) => n.id !== target.id)].slice(
                  0,
                  100
                )
              : [target];
            return updateDoc(doc(db, "users", user.uid, "projects", projectId), {
              schemaVersion: CURRENT_SCHEMA_VERSION,
              notes: restored,
              updatedAt: new Date().toISOString(),
            });
          }),
      });
    }
  };

  const addExpense = async (
    expense: Omit<
      Expense,
      "id" | "schemaVersion" | "createdAt" | "updatedAt"
    >
  ) => {
    if (!user) return;
    const now = new Date().toISOString();
    const createdRef = await runWrite(() =>
      addDoc(collection(db, "users", user.uid, "expenses"), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        amountPaise: Math.max(1, Math.trunc(expense.amountPaise)),
        categoryId: expense.categoryId,
        paymentMethod: expense.paymentMethod,
        date: expense.date,
        note: expense.note.trim(),
        recurringTemplateId: expense.recurringTemplateId ?? null,
        occurrenceKey: expense.occurrenceKey ?? null,
        createdAt: now,
        updatedAt: now,
      })
    );
    pushUndo({
      label: `Added ${formatInrFromPaise(expense.amountPaise)}`,
      undo: () =>
        runWrite(() =>
          deleteDoc(doc(db, "users", user.uid, "expenses", createdRef.id))
        ),
    });
  };

  const updateExpense = async (id: string, updates: Partial<Expense>) => {
    if (!user) return;
    const previous = expenses.find((e) => e.id === id);
    const now = new Date().toISOString();
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "expenses", id), {
        ...updates,
        ...(updates.amountPaise !== undefined
          ? { amountPaise: Math.max(1, Math.trunc(updates.amountPaise)) }
          : {}),
        schemaVersion: CURRENT_SCHEMA_VERSION,
        updatedAt: now,
      })
    );
    if (previous) {
      const { id: _ignored, ...prevRest } = previous;
      void _ignored;
      pushUndo({
        label: `Updated ${formatInrFromPaise(
          updates.amountPaise ?? previous.amountPaise
        )}`,
        undo: () =>
          runWrite(() =>
            setDoc(doc(db, "users", user.uid, "expenses", id), prevRest)
          ),
      });
    }
  };

  const deleteExpense = async (id: string) => {
    if (!user) return;
    const snapshot = expenses.find((e) => e.id === id);
    await runWrite(() =>
      deleteDoc(doc(db, "users", user.uid, "expenses", id))
    );
    if (snapshot) {
      const { id: _ignored, ...rest } = snapshot;
      void _ignored;
      pushUndo({
        label: `Deleted ${formatInrFromPaise(snapshot.amountPaise)}`,
        undo: () =>
          runWrite(() =>
            setDoc(doc(db, "users", user.uid, "expenses", id), rest)
          ),
      });
    }
  };

  const persistExpenseSettings = async (payload: ExpenseSettings) => {
    if (!user) return;
    const prevSettings = expenseSettings;
    setExpenseSettings(payload);

    const writePromise = runWrite(() =>
      setDoc(doc(db, "users", user.uid, "expenseSettings", "config"), payload)
    ).catch((err) => {
      setExpenseSettings(prevSettings);
      throw err;
    });

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      void writePromise.catch(() => {});
      return;
    }

    await writePromise;
  };

  const saveExpenseSettings = async (
    next: Omit<ExpenseSettings, "schemaVersion" | "updatedAt">
  ) => {
    if (!user) return;
    await persistExpenseSettings({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      monthlyBudgetPaise: next.monthlyBudgetPaise,
      categories: next.categories,
      updatedAt: new Date().toISOString(),
    });
  };

  const addExpenseCategory = async (
    name: string,
    budgetPaise: number | null = null
  ): Promise<ExpenseCategory> => {
    if (!user) {
      throw new Error("You must be signed in to add an expense category.");
    }
    const created = createExpenseCategory(
      name,
      expenseSettings.categories,
      budgetPaise
    );
    if (!created) {
      throw new Error("Category name cannot be empty.");
    }
    if (created.isDuplicate) {
      return created.category;
    }
    if (expenseSettings.categories.length >= 40) {
      throw new Error("Maximum of 40 expense categories reached.");
    }

    await persistExpenseSettings({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      monthlyBudgetPaise: expenseSettings.monthlyBudgetPaise,
      categories: [...expenseSettings.categories, created.category],
      updatedAt: new Date().toISOString(),
    });
    return created.category;
  };

  const syncRecurringExpenses = useCallback(
    async (upToDateKey?: string): Promise<number> => {
      if (!user || recurringSyncInFlightRef.current) return 0;
      const targetKey = upToDateKey || toLocalDateKey(new Date());
      const nowIso = new Date().toISOString();
      const plan = computeDueRecurringExpenses(
        expenseRecurrences,
        expenses,
        targetKey,
        nowIso
      );
      if (
        plan.expensesToCreate.length === 0 &&
        plan.templateUpdates.length === 0
      ) {
        return 0;
      }

      recurringSyncInFlightRef.current = true;
      try {
        await runWrite(async () => {
          const ops: Array<() => void> = [];
          const allBatches: Array<ReturnType<typeof writeBatch>> = [];
          let batch = writeBatch(db);
          let countInBatch = 0;

          const pushOp = (fn: () => void) => {
            ops.push(fn);
          };
          void pushOp;

          for (const item of plan.expensesToCreate) {
            batch.set(
              doc(db, "users", user.uid, "expenses", item.id),
              item.data,
              { merge: false }
            );
            countInBatch++;
            if (countInBatch >= 350) {
              allBatches.push(batch);
              batch = writeBatch(db);
              countInBatch = 0;
            }
          }
          for (const upd of plan.templateUpdates) {
            batch.update(
              doc(db, "users", user.uid, "expenseRecurrences", upd.id),
              {
                lastGeneratedDate: upd.lastGeneratedDate,
                updatedAt: nowIso,
              }
            );
            countInBatch++;
            if (countInBatch >= 350) {
              allBatches.push(batch);
              batch = writeBatch(db);
              countInBatch = 0;
            }
          }
          if (countInBatch > 0) {
            allBatches.push(batch);
          }
          for (const b of allBatches) {
            await b.commit();
          }
        });
        return plan.expensesToCreate.length;
      } finally {
        recurringSyncInFlightRef.current = false;
      }
    },
    [user, expenseRecurrences, expenses, runWrite]
  );

  useEffect(() => {
    if (!user || !expensesReady || !recurrencesReady) return;
    syncRecurringExpenses().catch(() => {});
  }, [user, expensesReady, recurrencesReady, syncRecurringExpenses]);

  const addExpenseRecurrence = async (
    recurrence: Omit<
      ExpenseRecurrence,
      "id" | "schemaVersion" | "createdAt" | "updatedAt" | "lastGeneratedDate"
    >
  ) => {
    if (!user) return;
    const now = new Date().toISOString();
    const docRef = await runWrite(() =>
      addDoc(collection(db, "users", user.uid, "expenseRecurrences"), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        amountPaise: Math.max(1, Math.trunc(recurrence.amountPaise)),
        categoryId: recurrence.categoryId,
        paymentMethod: recurrence.paymentMethod,
        note: recurrence.note.trim(),
        frequency: recurrence.frequency,
        startDate: recurrence.startDate,
        lastGeneratedDate: null,
        active: recurrence.active,
        createdAt: now,
        updatedAt: now,
      })
    );
    // Immediately materialize any due occurrences up to today cleanly
    const createdModel: ExpenseRecurrence = {
      id: docRef.id,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      ...recurrence,
      lastGeneratedDate: null,
      createdAt: now,
      updatedAt: now,
    };
    const plan = computeDueRecurringExpenses(
      [createdModel],
      expenses,
      toLocalDateKey(new Date()),
      now
    );
    if (
      plan.expensesToCreate.length > 0 ||
      plan.templateUpdates.length > 0
    ) {
      await runWrite(async () => {
        const batch = writeBatch(db);
        for (const item of plan.expensesToCreate) {
          batch.set(doc(db, "users", user.uid, "expenses", item.id), item.data);
        }
        for (const upd of plan.templateUpdates) {
          batch.update(
            doc(db, "users", user.uid, "expenseRecurrences", upd.id),
            {
              lastGeneratedDate: upd.lastGeneratedDate,
              updatedAt: now,
            }
          );
        }
        await batch.commit();
      });
    }
  };

  const updateExpenseRecurrence = async (
    id: string,
    updates: Partial<ExpenseRecurrence>
  ) => {
    if (!user) return;
    const previous = expenseRecurrences.find((r) => r.id === id);
    const cleanUpdates: Partial<ExpenseRecurrence> = {
      ...updates,
      ...(updates.amountPaise !== undefined
        ? { amountPaise: Math.max(1, Math.trunc(updates.amountPaise)) }
        : {}),
      ...(updates.note !== undefined ? { note: updates.note.trim() } : {}),
    };
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "expenseRecurrences", id), {
        ...cleanUpdates,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        updatedAt: new Date().toISOString(),
      })
    );
    if (previous) {
      const { id: _ignored, ...prevRest } = previous;
      void _ignored;
      pushUndo({
        label: `Updated recurring "${
          (cleanUpdates.note ?? previous.note) || previous.categoryId
        }"`,
        undo: () =>
          runWrite(() =>
            setDoc(
              doc(db, "users", user.uid, "expenseRecurrences", id),
              prevRest
            )
          ),
      });
    }
  };

  const deleteExpenseRecurrence = async (id: string) => {
    if (!user) return;
    const snapshot = expenseRecurrences.find((r) => r.id === id);
    await runWrite(() =>
      deleteDoc(doc(db, "users", user.uid, "expenseRecurrences", id))
    );
    if (snapshot) {
      const { id: _ignored, ...rest } = snapshot;
      void _ignored;
      pushUndo({
        label: `Removed recurring "${snapshot.note || snapshot.categoryId}"`,
        undo: () =>
          runWrite(() =>
            setDoc(doc(db, "users", user.uid, "expenseRecurrences", id), rest)
          ),
      });
    }
  };

  const addAchievement = async (
    achievement: Omit<
      Achievement,
      "id" | "schemaVersion" | "createdAt" | "updatedAt"
    >
  ) => {
    if (!user) return;
    const now = new Date().toISOString();
    await runWrite(() =>
      addDoc(collection(db, "users", user.uid, "achievements"), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        title: achievement.title.trim(),
        type: achievement.type,
        date: achievement.date,
        issuer: achievement.issuer.trim(),
        description: achievement.description.trim(),
        tags: achievement.tags,
        links: achievement.links,
        createdAt: now,
        updatedAt: now,
      })
    );
  };

  const updateAchievement = async (
    id: string,
    updates: Partial<Achievement>
  ) => {
    if (!user) return;
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "achievements", id), {
        ...updates,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        updatedAt: new Date().toISOString(),
      })
    );
  };

  const deleteAchievement = async (id: string) => {
    if (!user) return;
    const snapshot = achievements.find((a) => a.id === id);
    await runWrite(() =>
      deleteDoc(doc(db, "users", user.uid, "achievements", id))
    );
    if (snapshot) {
      const { id: _ignored, ...rest } = snapshot;
      void _ignored;
      pushUndo({
        label: `Deleted achievement "${snapshot.title}"`,
        undo: () =>
          runWrite(() =>
            setDoc(doc(db, "users", user.uid, "achievements", id), rest)
          ),
      });
    }
  };

  const addMeetingNote = async (
    note: Omit<
      MeetingNote,
      | "id"
      | "schemaVersion"
      | "createdAt"
      | "updatedAt"
      | "archived"
      | "archivedAt"
    >
  ): Promise<string | null> => {
    if (!user) return null;
    const now = new Date().toISOString();
    let createdId: string | null = null;
    await runWrite(async () => {
      const createdRef = await addDoc(
        collection(db, "users", user.uid, "meetings"),
        {
          schemaVersion: CURRENT_SCHEMA_VERSION,
          title: note.title.trim() || "Untitled Meeting",
          categoryId: note.categoryId || "office",
          groupName: note.groupName.trim(),
          date: note.date,
          startTime: note.startTime ?? null,
          endTime: note.endTime ?? null,
          location: note.location.trim(),
          attendees: note.attendees,
          agenda: note.agenda,
          minutes: note.minutes,
          decisions: note.decisions,
          actionItems: note.actionItems,
          tags: note.tags,
          projectId: note.projectId ?? null,
          goalId: note.goalId ?? null,
          calendarEventId: note.calendarEventId ?? null,
          archived: false,
          archivedAt: null,
          createdAt: now,
          updatedAt: now,
        }
      );
      createdId = createdRef.id;
    });
    return createdId;
  };

  const updateMeetingNote = async (
    id: string,
    updates: Partial<MeetingNote>
  ) => {
    if (!user) return;
    const { id: _ignored, ...cleanUpdates } = updates;
    void _ignored;
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "meetings", id), {
        ...cleanUpdates,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        updatedAt: new Date().toISOString(),
      })
    );
  };

  const toggleArchiveMeeting = async (id: string, archived: boolean) => {
    if (!user) return;
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "meetings", id), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        archived,
        archivedAt: archived ? toLocalDateKey(new Date()) : null,
        updatedAt: new Date().toISOString(),
      })
    );
  };

  const deleteMeetingNote = async (id: string) => {
    if (!user) return;
    const snapshot = meetings.find((m) => m.id === id);
    await runWrite(() => deleteDoc(doc(db, "users", user.uid, "meetings", id)));
    if (snapshot) {
      const { id: _ignored, ...rest } = snapshot;
      void _ignored;
      pushUndo({
        label: `Deleted meeting "${snapshot.title}"`,
        undo: () =>
          runWrite(() =>
            setDoc(doc(db, "users", user.uid, "meetings", id), rest)
          ),
      });
    }
  };

  const persistMeetingSettings = async (payload: MeetingSettings) => {
    if (!user) return;
    const prevSettings = meetingSettings;
    setMeetingSettings(payload);

    const writePromise = runWrite(() =>
      setDoc(doc(db, "users", user.uid, "meetingSettings", "config"), payload)
    ).catch((err) => {
      setMeetingSettings(prevSettings);
      throw err;
    });

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      void writePromise.catch(() => {});
      return;
    }

    await writePromise;
  };

  const saveMeetingSettings = async (
    next: Omit<MeetingSettings, "schemaVersion" | "updatedAt">
  ) => {
    if (!user) return;
    await persistMeetingSettings({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      categories: next.categories,
      updatedAt: new Date().toISOString(),
    });
  };

  const addMeetingCategory = async (name: string): Promise<MeetingCategory> => {
    if (!user) {
      throw new Error("You must be signed in to add a meeting category.");
    }
    const created = createMeetingCategory(name, meetingSettings.categories);
    if (!created) {
      throw new Error("Category name cannot be empty.");
    }
    if (created.isDuplicate) {
      return created.category;
    }
    if (meetingSettings.categories.length >= 40) {
      throw new Error("Maximum of 40 meeting categories reached.");
    }
    await persistMeetingSettings({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      categories: [...meetingSettings.categories, created.category],
      updatedAt: new Date().toISOString(),
    });
    return created.category;
  };

  const pushMeetingActionItemToTask = async (
    meetingId: string,
    actionItemId: string
  ): Promise<string | null> => {
    if (!user) return null;
    const meeting = meetings.find((m) => m.id === meetingId);
    if (!meeting) return null;
    const item = meeting.actionItems.find((a) => a.id === actionItemId);
    if (!item) return null;
    if (item.linkedTaskId) return item.linkedTaskId;

    const categoryName = getMeetingCategoryName(
      meeting.categoryId,
      meetingSettings.categories
    );
    const nowIso = new Date().toISOString();
    let taskId: string | null = null;

    await runWrite(async () => {
      const createdRef = await addDoc(
        collection(db, "users", user.uid, "tasks"),
        {
          schemaVersion: CURRENT_SCHEMA_VERSION,
          title: item.text,
          description: [
            `From meeting: ${meeting.title} (${categoryName})`,
            item.assignee ? `Owner: ${item.assignee}` : "",
          ]
            .filter(Boolean)
            .join(" · "),
          priority: "medium",
          tag: categoryName.slice(0, 50) || "Meeting",
          deadline: item.dueDate || meeting.date,
          projectId: meeting.projectId ?? null,
          isReminder: Boolean(item.dueDate),
          reminderMinutesBefore: item.dueDate ? 30 : null,
          recurrence: "none",
          snoozedUntil: null,
          subtasks: [],
          completed: item.completed,
          completedAt: item.completed ? nowIso : null,
          completedDate: item.completed ? toLocalDateKey(new Date()) : null,
          createdAt: nowIso,
        }
      );
      taskId = createdRef.id;

      const updatedActions = meeting.actionItems.map((a) =>
        a.id === actionItemId ? { ...a, linkedTaskId: createdRef.id } : a
      );
      await updateDoc(doc(db, "users", user.uid, "meetings", meetingId), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        actionItems: updatedActions,
        updatedAt: nowIso,
      });
    });

    return taskId;
  };

  const addGoal = async (
    goal: Omit<
      Goal,
      "id" | "schemaVersion" | "createdAt" | "updatedAt" | "completed"
    >
  ) => {
    if (!user) return;
    const now = new Date().toISOString();
    const cleanMilestones = goal.milestones.map((m) => ({
      id: m.id,
      title: m.title,
      done: m.done,
      ...(m.targetDate ? { targetDate: m.targetDate } : {}),
    }));
    await runWrite(() =>
      addDoc(collection(db, "users", user.uid, "goals"), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        title: goal.title,
        description: goal.description,
        year: goal.year,
        period: goal.period,
        targetDate: goal.targetDate,
        linkedHabitIds: goal.linkedHabitIds,
        linkedTaskIds: goal.linkedTaskIds,
        linkedProjectIds: goal.linkedProjectIds || [],
        milestones: cleanMilestones,
        completed: false,
        createdAt: now,
        updatedAt: now,
      })
    );
  };

  const updateGoal = async (id: string, updates: Partial<Goal>) => {
    if (!user) return;
    const payload: Record<string, unknown> = {
      ...updates,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
    };
    if (updates.milestones) {
      payload.milestones = updates.milestones.map((m) => ({
        id: m.id,
        title: m.title,
        done: m.done,
        ...(m.targetDate ? { targetDate: m.targetDate } : {}),
      }));
    }
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "goals", id), payload)
    );
  };

  const toggleGoalMilestone = async (goalId: string, milestoneId: string) => {
    if (!user) return;
    const existing = goals.find((g) => g.id === goalId);
    if (!existing) return;
    const nextMilestones = existing.milestones.map((m) =>
      m.id === milestoneId
        ? {
            id: m.id,
            title: m.title,
            done: !m.done,
            ...(m.targetDate ? { targetDate: m.targetDate } : {}),
          }
        : {
            id: m.id,
            title: m.title,
            done: m.done,
            ...(m.targetDate ? { targetDate: m.targetDate } : {}),
          }
    );
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "goals", goalId), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        milestones: nextMilestones,
        updatedAt: new Date().toISOString(),
      })
    );
  };

  const deleteGoal = async (id: string) => {
    if (!user) return;
    const snapshot = goals.find((g) => g.id === id);
    await runWrite(() => deleteDoc(doc(db, "users", user.uid, "goals", id)));
    if (snapshot) {
      const { id: _ignored, ...rest } = snapshot;
      void _ignored;
      pushUndo({
        label: `Deleted goal "${snapshot.title}"`,
        undo: () =>
          runWrite(() =>
            setDoc(doc(db, "users", user.uid, "goals", id), rest)
          ),
      });
    }
  };

  const saveWeeklyReview = async (review: Omit<WeeklyReview, "updatedAt">) => {
    if (!user) return;
    const payload: WeeklyReview = {
      ...review,
      updatedAt: new Date().toISOString(),
    };
    await runWrite(() =>
      setDoc(doc(db, "users", user.uid, "weeklyReviews", review.weekKey), payload)
    );
  };

  const saveDayNote = useCallback(
    async (
      dateKey: string,
      note: string,
      mood: JournalMood | null,
      extra?: {
        title?: string;
        tags?: string[];
        prompt?: string;
        clearAll?: boolean;
      }
    ) => {
      if (!user) return;
      const cleanNote = note.trim();
      const existing = dayNotes[dateKey];
      const ref = doc(db, "users", user.uid, "dayNotes", dateKey);

      if (extra?.clearAll) {
        await runWrite(() => deleteDoc(ref));
        return;
      }

      const mergedTitle =
        extra && extra.title !== undefined
          ? extra.title.trim().slice(0, 160)
          : (existing?.title || "").trim();
      const mergedPrompt =
        extra && extra.prompt !== undefined
          ? extra.prompt.trim().slice(0, 300)
          : (existing?.prompt || "").trim();
      const mergedTags =
        extra && extra.tags !== undefined
          ? Array.from(
              new Set(
                extra.tags
                  .map((t) => t.trim().toLowerCase().slice(0, 40))
                  .filter(Boolean)
              )
            ).slice(0, 15)
          : existing?.tags || [];

      if (
        !cleanNote &&
        !mood &&
        !mergedTitle &&
        !mergedPrompt &&
        mergedTags.length === 0
      ) {
        await runWrite(() => deleteDoc(ref));
        return;
      }

      const payload: DayNote = {
        date: dateKey,
        mood,
        note: cleanNote.slice(0, 25000),
        ...(mergedTitle ? { title: mergedTitle } : {}),
        ...(mergedTags.length > 0 ? { tags: mergedTags } : {}),
        ...(mergedPrompt ? { prompt: mergedPrompt } : {}),
        updatedAt: new Date().toISOString(),
      };
      await runWrite(() => setDoc(ref, payload));
    },
    [user, dayNotes, runWrite]
  );

  const runMigrationDryRun = async () => {
    if (!user) {
      throw new Error("Must be signed in to run migration dry run.");
    }
    return runWrite(() =>
      generateFirestoreMigrationDryRun(db, user.uid, DEFAULT_PROFILE)
    );
  };

  const applyMigration = async (plan: MigrationDryRunReport) => {
    if (!user) {
      throw new Error("Must be signed in to apply migration.");
    }
    return runWrite(() => executeMigrationPlan(db, user.uid, plan));
  };

  const syncGoogleCalendar = useCallback(
    async (silent = false) => {
      if (!user || calendarSyncInFlightRef.current) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      calendarSyncInFlightRef.current = true;
      if (!silent) {
        setCalendarSyncing(true);
        setDataError(null);
      }
      try {
        const idToken = await user.getIdToken();
        const origin =
          typeof window !== "undefined" ? window.location.origin : "";
        const res = await fetch("/api/gcal/sync", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${idToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ origin }),
        });
        const json = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || "Google Calendar sync failed.");
        }
      } catch (err) {
        if (!silent) {
          setDataError(
            err instanceof Error ? err.message : "Google Calendar sync failed."
          );
        }
      } finally {
        calendarSyncInFlightRef.current = false;
        if (!silent) setCalendarSyncing(false);
      }
    },
    [user]
  );

  const connectGoogleCalendar = useCallback(async () => {
    if (!user) throw new Error("Sign in first to connect Google Calendar.");
    setDataError(null);
    const idToken = await user.getIdToken();
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const res = await fetch("/api/gcal/auth-url", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ origin }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      url?: string;
      error?: string;
    };
    if (!res.ok || !json.url) {
      const msg = json.error || "Unable to start Google Calendar connection.";
      setDataError(msg);
      throw new Error(msg);
    }
    if (typeof window !== "undefined") {
      window.location.assign(json.url);
    }
  }, [user]);

  const disconnectGoogleCalendar = useCallback(async () => {
    if (!user) return;
    setCalendarSyncing(true);
    setDataError(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch("/api/gcal/disconnect", {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed disconnecting Google Calendar.");
      }
      setCalendarEvents([]);
      setGoogleCalendarStatus(createDefaultGoogleCalendarStatus());
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Failed disconnecting Google Calendar.";
      setDataError(msg);
      throw new Error(msg);
    } finally {
      setCalendarSyncing(false);
    }
  }, [user]);

  const createGoogleCalendarEvent = useCallback(
    async (input: {
      kind: "event" | "birthday";
      title: string;
      date: string;
      allDay?: boolean;
      startTime?: string | null;
      endTime?: string | null;
      location?: string;
      description?: string;
      reminderMinutesBefore?: number | null;
    }): Promise<CalendarEvent> => {
      if (!user) {
        throw new Error("Sign in first to create Google Calendar events.");
      }
      setDataError(null);
      const idToken = await user.getIdToken();
      const res = await fetch("/api/gcal/events", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${idToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(input),
      });
      const json = (await res.json().catch(() => ({}))) as {
        event?: CalendarEvent;
        error?: string;
      };
      if (!res.ok || !json.event) {
        const msg = json.error || "Unable to add event to Google Calendar.";
        setDataError(msg);
        throw new Error(msg);
      }
      setCalendarEvents((prev) =>
        sortCalendarEvents([
          ...prev.filter((e) => e.id !== json.event!.id),
          json.event!,
        ])
      );
      return json.event;
    },
    [user]
  );

  // Keep Google Calendar synced on app open, tab focus, and 5-min fallback interval
  useEffect(() => {
    if (!user || !isOnline || !googleCalendarStatus.connected) return;

    const maybeSync = () => {
      const lastMs = googleCalendarStatus.lastSyncedAt
        ? Date.parse(googleCalendarStatus.lastSyncedAt)
        : 0;
      if (!lastMs || Date.now() - lastMs > 2 * 60 * 1000) {
        void syncGoogleCalendar(true);
      }
    };

    maybeSync();

    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        maybeSync();
      }
    };

    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncGoogleCalendar(true);
      }
    }, 5 * 60 * 1000);

    return () => {
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      window.clearInterval(interval);
    };
  }, [
    user,
    isOnline,
    googleCalendarStatus.connected,
    googleCalendarStatus.lastSyncedAt,
    syncGoogleCalendar,
  ]);

  const importBackupJson = async (rawJson: string) => {
    if (!user) {
      throw new Error("Must be signed in to import backup.");
    }
    const parsed = parseAndValidateBackupJson(rawJson);
    return runWrite(() =>
      importBackupToFirestore(db, user.uid, parsed, DEFAULT_PROFILE)
    );
  };

  return (
    <TrackerContext.Provider
      value={{
        user,
        authLoading,
        authError,
        dataLoading,
        dataError,
        clearDataError,
        syncStatus,
        undoAction,
        runUndo,
        dismissUndo,
        selectedYear,
        setSelectedYear,
        availableYears,
        yearSummaries,
        saveYearSummary,
        profile,
        habits,
        habitLogs,
        logsByDate,
        restDays,
        restDaysByDate,
        toggleRestDay,
        tasks,
        projects,
        expenses,
        expenseRecurrences,
        expenseSettings,
        achievements,
        meetings,
        meetingSettings,
        calendarEvents,
        googleCalendarStatus,
        calendarSyncing,
        goals,
        signInWithGoogle,
        signOut,
        updateProfile,
        addHabit,
        updateHabit,
        toggleArchiveHabit,
        deleteHabit,
        setHabitLogValue,
        incrementHabitLogValue,
        addTask,
        updateTask,
        toggleTaskComplete,
        snoozeTask,
        toggleSubtask,
        deleteTask,
        addProject,
        updateProject,
        toggleArchiveProject,
        addProjectProgressNote,
        removeProjectProgressNote,
        addExpense,
        updateExpense,
        deleteExpense,
        saveExpenseSettings,
        addExpenseCategory,
        addExpenseRecurrence,
        updateExpenseRecurrence,
        deleteExpenseRecurrence,
        syncRecurringExpenses,
        addAchievement,
        updateAchievement,
        deleteAchievement,
        addMeetingNote,
        updateMeetingNote,
        toggleArchiveMeeting,
        deleteMeetingNote,
        saveMeetingSettings,
        addMeetingCategory,
        pushMeetingActionItemToTask,
        connectGoogleCalendar,
        syncGoogleCalendar,
        disconnectGoogleCalendar,
        createGoogleCalendarEvent,
        addGoal,
        updateGoal,
        toggleGoalMilestone,
        deleteGoal,
        weeklyReviews,
        saveWeeklyReview,
        dayNotes,
        saveDayNote,
        runMigrationDryRun,
        applyMigration,
        importBackupJson,
      }}
    >
      {children}
    </TrackerContext.Provider>
  );
}

export function useTracker() {
  const ctx = useContext(TrackerContext);
  if (!ctx) {
    throw new Error("useTracker must be used within TrackerProvider");
  }
  return ctx;
}
