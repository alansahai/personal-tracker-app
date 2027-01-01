"use client";

import React, { useEffect, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import {
  computeFocusTimerProgress,
  createFocusSession,
  FOCUS_TIMER_STORAGE_KEY,
  FocusTimerSession,
  formatCountdown,
  pauseFocusSession,
  resumeFocusSession,
} from "@/lib/focus-timer";
import { toLocalDateKey } from "@/lib/dates";
import { CheckCircle2, Pause, Play, Timer, Trash2 } from "lucide-react";

export function FocusTimerBanner() {
  const { habits, tasks, incrementHabitLogValue, toggleTaskComplete } =
    useTracker();
  const [session, setSession] = useState<FocusTimerSession | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [logging, setLogging] = useState(false);

  // Hydrate persisted focus timer from localStorage on mount + custom start events
  useEffect(() => {
    const loadFromStorage = () => {
      try {
        const raw = localStorage.getItem(FOCUS_TIMER_STORAGE_KEY);
        if (!raw) {
          setSession(null);
          return;
        }
        const parsed = JSON.parse(raw) as FocusTimerSession;
        if (parsed && parsed.id && parsed.durationMs > 0) {
          setSession(parsed);
          setNowMs(Date.now());
        }
      } catch {
        setSession(null);
      }
    };

    loadFromStorage();

    const onCustomUpdate = () => loadFromStorage();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        setNowMs(Date.now());
      }
    };

    window.addEventListener("alan-focus-timer-updated", onCustomUpdate);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("alan-focus-timer-updated", onCustomUpdate);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Tick every second while running
  useEffect(() => {
    if (!session || session.status !== "running") return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [session]);

  if (!session) return null;

  const progress = computeFocusTimerProgress(session, nowMs);

  const persist = (next: FocusTimerSession | null) => {
    if (next) {
      localStorage.setItem(FOCUS_TIMER_STORAGE_KEY, JSON.stringify(next));
    } else {
      localStorage.removeItem(FOCUS_TIMER_STORAGE_KEY);
    }
    setSession(next);
  };

  const handleFinishAndLog = async () => {
    setLogging(true);
    try {
      const mins = progress.loggedMinutes;
      if (session.targetType === "habit") {
        const habit = habits.find((h) => h.id === session.targetId);
        if (habit) {
          await incrementHabitLogValue(
            session.targetDateKey || toLocalDateKey(new Date()),
            habit,
            mins,
            `Focus session (${mins} mins)`
          );
        }
      } else if (session.targetType === "task") {
        const task = tasks.find((t) => t.id === session.targetId);
        if (task && !task.completed) {
          await toggleTaskComplete(task.id, true);
        }
      }
      persist(null);
    } catch {
      // Banner surfaces errors
    } finally {
      setLogging(false);
    }
  };

  return (
    <section
      aria-label="Active Focus Timer"
      className="mb-4 rounded-2xl border border-emerald-500/40 bg-[var(--bg-surface)] p-4 shadow-sm"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-[var(--tone-green)]">
            <Timer className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-base font-bold">
                {progress.isComplete
                  ? "00:00 · Complete!"
                  : formatCountdown(progress.remainingMs)}
              </span>
              <span className="rounded bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                {session.targetType === "habit" ? "Habit" : "Task"}
              </span>
            </div>
            <p className="truncate text-xs text-[var(--text-secondary)]">
              {session.targetTitle} · {progress.loggedMinutes} min elapsed
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5 sm:shrink-0">
          {!progress.isComplete &&
            (session.status === "running" ? (
              <button
                type="button"
                onClick={() => persist(pauseFocusSession(session, Date.now()))}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:border-[var(--tone-amber)]"
              >
                <Pause className="h-3.5 w-3.5" />
                Pause
              </button>
            ) : (
              <button
                type="button"
                onClick={() => persist(resumeFocusSession(session, Date.now()))}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:border-[var(--tone-green)]"
              >
                <Play className="h-3.5 w-3.5" />
                Resume
              </button>
            ))}

          <button
            type="button"
            disabled={logging}
            onClick={handleFinishAndLog}
            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {logging
              ? "Logging..."
              : session.targetType === "habit"
              ? `Finish & Log ${progress.loggedMinutes}m`
              : "Finish & Complete"}
          </button>

          <button
            type="button"
            onClick={() => persist(null)}
            aria-label="Discard focus timer"
            className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-rose-500/10 hover:text-[var(--tone-rose)]"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
        <div
          className="h-full rounded-full bg-emerald-500 transition-all duration-300"
          style={{ width: `${progress.progressPct}%` }}
        />
      </div>
    </section>
  );
}

export function startFocusSession(params: {
  targetType: "habit" | "task";
  targetId: string;
  targetTitle: string;
  targetDateKey: string;
  minutes: number;
}) {
  const session = createFocusSession(params);
  localStorage.setItem(FOCUS_TIMER_STORAGE_KEY, JSON.stringify(session));
  window.dispatchEvent(new Event("alan-focus-timer-updated"));
}
