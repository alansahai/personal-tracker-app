"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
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
} from "firebase/firestore";
import { auth, db, googleProvider, ALLOWED_EMAIL } from "@/lib/firebase";
import {
  CURRENT_SCHEMA_VERSION,
  Habit,
  HabitLog,
  PlannerTask,
  UserProfile,
  YearSummary,
} from "@/types/tracker";
import { deriveAvailableYears, toLocalDateKey } from "@/lib/dates";
import {
  normalizeHabit,
  normalizeHabitLog,
  normalizeProfile,
  normalizeTask,
  normalizeYearSummary,
} from "@/lib/schemas";
import {
  buildHabitLogDocId,
  computeYearSummary,
  HabitLogsByDate,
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

interface TrackerContextValue {
  user: User | null;
  authLoading: boolean;
  authError: string | null;
  dataLoading: boolean;
  dataError: string | null;
  clearDataError: () => void;
  selectedYear: number;
  setSelectedYear: (y: number) => void;
  availableYears: number[];
  yearSummaries: Record<number, YearSummary>;
  saveYearSummary: (year: number) => Promise<void>;
  profile: UserProfile;
  habits: Habit[];
  habitLogs: HabitLog[];
  logsByDate: HabitLogsByDate;
  tasks: PlannerTask[];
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
  deleteTask: (id: string) => Promise<void>;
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
  const [yearSummaries, setYearSummaries] = useState<Record<number, YearSummary>>({});
  const [tasks, setTasks] = useState<PlannerTask[]>([]);

  const clearDataError = useCallback(() => setDataError(null), []);

  const availableYears = useMemo(() => {
    const dateKeys: string[] = [
      ...habits.map((h) => h.startDate),
      ...habitLogs.map((l) => l.date),
      ...tasks.map((t) => t.deadline),
    ];
    const configuredYears = Object.keys(profile.yearSettings || {})
      .map(Number)
      .filter((n) => !Number.isNaN(n));
    return deriveAvailableYears({
      currentYear: new Date().getFullYear(),
      targetYear: profile.targetYear,
      dateKeys,
      summaryYears: Object.keys(yearSummaries).map(Number),
      configuredYears: [...configuredYears, selectedYear],
    });
  }, [habits, habitLogs, tasks, profile.targetYear, profile.yearSettings, yearSummaries, selectedYear]);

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

  // Core user/habits/tasks/yearSummaries listeners (independent of selectedYear)
  useEffect(() => {
    if (!user) {
      setHabits([]);
      setHabitLogs([]);
      setYearSummaries({});
      setTasks([]);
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
      (snap) => {
        const list: Habit[] = snap.docs.map((d) =>
          normalizeHabit(d.id, d.data() as Record<string, unknown>)
        );
        setHabits(list);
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
      (snap) => {
        const list: PlannerTask[] = snap.docs.map((d) =>
          normalizeTask(d.id, d.data() as Record<string, unknown>)
        );
        setTasks(list);
      },
      handleSnapError
    );

    return () => {
      unsubProfile();
      unsubHabits();
      unsubSummaries();
      unsubTasks();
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
      (snap) => {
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

    return () => unsubHabitLogs();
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
      if (
        code === "auth/popup-blocked" ||
        code === "auth/cancelled-popup-request" ||
        isWindowOpenError
      ) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw err;
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
  };

  const runWrite = async <T,>(fn: () => Promise<T>): Promise<T> => {
    try {
      setDataError(null);
      return await fn();
    } catch (err) {
      const msg = formatFirestoreError(err);
      setDataError(msg);
      throw new Error(msg);
    }
  };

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
    await runWrite(async () => {
      await addDoc(collection(db, "users", user.uid, "tasks"), {
        ...task,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        completed: false,
        completedAt: null,
        completedDate: null,
        createdAt: new Date().toISOString(),
      });
    });
  };

  const updateTask = async (id: string, updates: Partial<PlannerTask>) => {
    if (!user) return;
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "tasks", id), {
        ...updates,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      })
    );
  };

  const toggleTaskComplete = async (id: string, completed: boolean) => {
    if (!user) return;
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "tasks", id), {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        completed,
        completedAt: completed ? new Date().toISOString() : null,
        completedDate: completed ? toLocalDateKey(new Date()) : null,
      })
    );
  };

  const deleteTask = async (id: string) => {
    if (!user) return;
    await runWrite(() => deleteDoc(doc(db, "users", user.uid, "tasks", id)));
  };

  const saveYearSummary = async (year: number) => {
    if (!user) return;
    const summary = computeYearSummary(year, habits, logsByDate);
    await runWrite(() =>
      setDoc(doc(db, "users", user.uid, "yearSummaries", String(year)), summary)
    );
  };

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
        selectedYear,
        setSelectedYear,
        availableYears,
        yearSummaries,
        saveYearSummary,
        profile,
        habits,
        habitLogs,
        logsByDate,
        tasks,
        signInWithGoogle,
        signOut,
        updateProfile,
        addHabit,
        updateHabit,
        toggleArchiveHabit,
        setHabitLogValue,
        incrementHabitLogValue,
        addTask,
        updateTask,
        toggleTaskComplete,
        deleteTask,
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
