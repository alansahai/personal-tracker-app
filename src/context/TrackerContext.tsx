"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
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
} from "firebase/firestore";
import { auth, db, googleProvider, ALLOWED_EMAIL } from "@/lib/firebase";
import {
  UserProfile,
  Habit,
  DayLog,
  HabitLogEntry,
  PlannerTask,
} from "@/types/tracker";
import { toLocalDateKey } from "@/lib/dates";

const DEFAULT_PROFILE: UserProfile = {
  displayName: "Alan S",
  handle: "@alansahai",
  motto:
    "Small daily commits build extraordinary years. 365 days of relentless focus.",
  heatmapTheme: "github-green",
  colorMode: "dark",
  targetYear: 2027,
  createdAt: new Date().toISOString(),
};

interface TrackerContextValue {
  user: User | null;
  authLoading: boolean;
  authError: string | null;
  dataLoading: boolean;
  dataError: string | null;
  clearDataError: () => void;
  profile: UserProfile;
  habits: Habit[];
  logsByDate: Record<string, DayLog>;
  tasks: PlannerTask[];
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  addHabit: (
    habit: Omit<Habit, "id" | "createdAt" | "updatedAt" | "archived">
  ) => Promise<void>;
  updateHabit: (id: string, updates: Partial<Habit>) => Promise<void>;
  toggleArchiveHabit: (id: string, archived: boolean) => Promise<void>;
  logHabitForDate: (
    dateKey: string,
    habitId: string,
    entry: Omit<HabitLogEntry, "updatedAt">
  ) => Promise<void>;
  addTask: (
    task: Omit<PlannerTask, "id" | "createdAt" | "completed" | "completedAt">
  ) => Promise<void>;
  updateTask: (id: string, updates: Partial<PlannerTask>) => Promise<void>;
  toggleTaskComplete: (id: string, completed: boolean) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
}

const TrackerContext = createContext<TrackerContextValue | null>(null);

function getUserEmail(u: User): string {
  return (u.email || u.providerData?.[0]?.email || "").trim().toLowerCase();
}

function formatFirestoreError(err: unknown): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code: unknown }).code)
      : "";
  if (code === "permission-denied") {
    return "Firestore permission denied. Make sure you published the updated firestore.rules in Firebase Console.";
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
  const [habits, setHabits] = useState<Habit[]>([]);
  const [logsByDate, setLogsByDate] = useState<Record<string, DayLog>>({});
  const [tasks, setTasks] = useState<PlannerTask[]>([]);

  const clearDataError = useCallback(() => setDataError(null), []);

  // Apply color-scheme to :root
  useEffect(() => {
    const root = document.documentElement;
    if (profile.colorMode === "system") {
      root.removeAttribute("data-theme");
    } else {
      root.setAttribute("data-theme", profile.colorMode);
    }
  }, [profile.colorMode]);

  // Register PWA service worker
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  // Handle redirect auth + auth state listener (strictly locked to ALLOWED_EMAIL)
  useEffect(() => {
    let active = true;
    let redirectDone = false;
    let latestUser: User | null | undefined = undefined;

    const finalize = async (u: User | null) => {
      if (!active) return;
      if (u && getUserEmail(u) !== ALLOWED_EMAIL) {
        await firebaseSignOut(auth);
        if (!active) return;
        setUser(null);
        setAuthError(
          `Access denied. Only ${ALLOWED_EMAIL} is authorized to access this tracker.`
        );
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
          if (getUserEmail(res.user) !== ALLOWED_EMAIL) {
            await firebaseSignOut(auth);
            setUser(null);
            setAuthError(
              `Access denied. Only ${ALLOWED_EMAIL} is authorized to access this tracker.`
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

  // Seed initial user profile & "No Junk Food Today" habit deterministically on first login
  const ensureInitialSeed = useCallback(async (uid: string) => {
    try {
      const userRef = doc(db, "users", uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        const now = new Date().toISOString();
        await setDoc(
          userRef,
          {
            ...DEFAULT_PROFILE,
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
            title: "No Junk Food Today",
            description: "Stay clean on nutrition — zero processed junk food.",
            type: "boolean",
            unit: "day",
            minTarget: 1,
            stretchTarget: 1,
            pinned: true,
            archived: false,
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

  // Firestore real-time listeners
  useEffect(() => {
    if (!user) {
      setHabits([]);
      setLogsByDate({});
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
          setProfile({ ...DEFAULT_PROFILE, ...(snap.data() as UserProfile) });
        }
        setDataLoading(false);
      },
      handleSnapError
    );

    const unsubHabits = onSnapshot(
      query(collection(db, "users", uid, "habits"), orderBy("createdAt", "asc")),
      (snap) => {
        const list: Habit[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Habit, "id">),
        }));
        setHabits(list);
      },
      handleSnapError
    );

    const unsubLogs = onSnapshot(
      collection(db, "users", uid, "logs"),
      (snap) => {
        const map: Record<string, DayLog> = {};
        snap.docs.forEach((d) => {
          map[d.id] = { date: d.id, ...(d.data() as Omit<DayLog, "date">) };
        });
        setLogsByDate(map);
      },
      handleSnapError
    );

    const unsubTasks = onSnapshot(
      query(collection(db, "users", uid, "tasks"), orderBy("deadline", "asc")),
      (snap) => {
        const list: PlannerTask[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<PlannerTask, "id">),
        }));
        setTasks(list);
      },
      handleSnapError
    );

    return () => {
      unsubProfile();
      unsubHabits();
      unsubLogs();
      unsubTasks();
    };
  }, [user, ensureInitialSeed]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    if (typeof window === "undefined" || typeof window.open !== "function") {
      await signInWithRedirect(auth, googleProvider);
      return;
    }
    try {
      const res = await signInWithPopup(auth, googleProvider);
      if (getUserEmail(res.user) !== ALLOWED_EMAIL) {
        await firebaseSignOut(auth);
        throw new Error(
          `Access denied. Only ${ALLOWED_EMAIL} is authorized to access this tracker.`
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

  const signInWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    if (email.trim().toLowerCase() !== ALLOWED_EMAIL) {
      throw new Error(
        `Access denied. Only ${ALLOWED_EMAIL} is authorized to sign in.`
      );
    }
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const signUpWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    if (email.trim().toLowerCase() !== ALLOWED_EMAIL) {
      throw new Error(
        `Access denied. Only ${ALLOWED_EMAIL} is authorized to register.`
      );
    }
    await createUserWithEmailAndPassword(auth, email.trim(), password);
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
  };

  const runWrite = async (fn: () => Promise<void>) => {
    try {
      setDataError(null);
      await fn();
    } catch (err) {
      setDataError(formatFirestoreError(err));
    }
  };

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!user) return;
    await runWrite(() =>
      setDoc(doc(db, "users", user.uid), updates, { merge: true })
    );
  };

  const addHabit = async (
    habit: Omit<Habit, "id" | "createdAt" | "updatedAt" | "archived">
  ) => {
    if (!user) return;
    const now = new Date().toISOString();
    await runWrite(async () => {
      await addDoc(collection(db, "users", user.uid, "habits"), {
        ...habit,
        archived: false,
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
        updatedAt: new Date().toISOString(),
      })
    );
  };

  const toggleArchiveHabit = async (id: string, archived: boolean) => {
    if (!user) return;
    const payload: {
      archived: boolean;
      updatedAt: string;
      pinned?: boolean;
    } = {
      archived,
      updatedAt: new Date().toISOString(),
    };
    if (archived) {
      payload.pinned = false;
    }
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "habits", id), payload)
    );
  };

  const logHabitForDate = async (
    dateKey: string,
    habitId: string,
    entry: Omit<HabitLogEntry, "updatedAt">
  ) => {
    if (!user) return;
    const key = dateKey || toLocalDateKey(new Date());
    const now = new Date().toISOString();
    const logRef = doc(db, "users", user.uid, "logs", key);
    await runWrite(() =>
      setDoc(
        logRef,
        {
          date: key,
          updatedAt: now,
          entries: {
            [habitId]: {
              completed: entry.completed,
              value: entry.value,
              note: entry.note ?? "",
              updatedAt: now,
            },
          },
        },
        { merge: true }
      )
    );
  };

  const addTask = async (
    task: Omit<PlannerTask, "id" | "createdAt" | "completed" | "completedAt">
  ) => {
    if (!user) return;
    await runWrite(async () => {
      await addDoc(collection(db, "users", user.uid, "tasks"), {
        ...task,
        completed: false,
        completedAt: null,
        createdAt: new Date().toISOString(),
      });
    });
  };

  const updateTask = async (id: string, updates: Partial<PlannerTask>) => {
    if (!user) return;
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "tasks", id), updates)
    );
  };

  const toggleTaskComplete = async (id: string, completed: boolean) => {
    if (!user) return;
    await runWrite(() =>
      updateDoc(doc(db, "users", user.uid, "tasks", id), {
        completed,
        completedAt: completed ? new Date().toISOString() : null,
      })
    );
  };

  const deleteTask = async (id: string) => {
    if (!user) return;
    await runWrite(() => deleteDoc(doc(db, "users", user.uid, "tasks", id)));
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
        profile,
        habits,
        logsByDate,
        tasks,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        signOut,
        updateProfile,
        addHabit,
        updateHabit,
        toggleArchiveHabit,
        logHabitForDate,
        addTask,
        updateTask,
        toggleTaskComplete,
        deleteTask,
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
