"use client";

import React, { useMemo, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { addCalendarDays, toLocalDateKey } from "@/lib/dates";
import {
  deriveHabitLogStatus,
  isHabitActiveOnDate,
  isHabitDueOnDate,
} from "@/lib/scoring";
import { Habit } from "@/types/tracker";
import { HabitLogEditorModal } from "./HabitLogEditorModal";
import { Check, Edit3, Minus, Plus, Sparkles, Zap } from "lucide-react";

/**
 * Portfolio's everyday Quick Log panel. Supports logging Today, Yesterday, or any
 * past date (for forgotten logs or extra GitHub commits) with counters and notes,
 * while intentionally keeping habit deletion absent from Portfolio.
 */
export function QuickLogBar() {
  const {
    habits,
    logsByDate,
    setHabitLogValue,
    incrementHabitLogValue,
  } = useTracker();
  const todayKey = toLocalDateKey(new Date());
  const yesterdayKey = addCalendarDays(todayKey, -1);

  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const effectiveDate = selectedDate || todayKey;
  const dayEntries = useMemo(
    () => logsByDate[effectiveDate] || {},
    [logsByDate, effectiveDate]
  );

  const activeHabits = useMemo(() => {
    if (effectiveDate === todayKey) {
      return habits.filter(
        (h) => !h.archived && isHabitDueOnDate(h, effectiveDate, logsByDate)
      );
    }
    return habits.filter(
      (h) => isHabitActiveOnDate(h, effectiveDate) || Boolean(dayEntries[h.id])
    );
  }, [habits, effectiveDate, todayKey, logsByDate, dayEntries]);

  const [loggingHabit, setLoggingHabit] = useState<Habit | null>(null);

  const handleTapHabit = async (habit: Habit) => {
    const existing = dayEntries[habit.id];
    const isDone = existing
      ? deriveHabitLogStatus(existing).completed
      : false;

    if (habit.type === "boolean") {
      try {
        await setHabitLogValue(
          effectiveDate,
          habit,
          isDone ? 0 : 1,
          existing?.note || ""
        );
      } catch {
        // Error surfaced in global banner
      }
      return;
    }

    setLoggingHabit(habit);
  };

  if (habits.filter((h) => !h.archived).length === 0) return null;

  return (
    <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 shrink-0 text-[var(--tone-green)]" />
          <h2 className="text-sm font-semibold">
            5-Second Quick Log ·{" "}
            {effectiveDate === todayKey
              ? "Today"
              : effectiveDate === yesterdayKey
              ? "Yesterday"
              : effectiveDate}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDate(todayKey)}
            className={`min-h-[30px] rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              effectiveDate === todayKey
                ? "border-emerald-500/60 bg-emerald-500/15 text-[var(--tone-green)]"
                : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(yesterdayKey)}
            className={`min-h-[30px] rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              effectiveDate === yesterdayKey
                ? "border-emerald-500/60 bg-emerald-500/15 text-[var(--tone-green)]"
                : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Yesterday
          </button>
          <input
            type="date"
            aria-label="Quick log date"
            value={effectiveDate}
            max={todayKey}
            onChange={(e) => setSelectedDate(e.target.value || todayKey)}
            className="min-h-[30px] rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-1 font-mono-num text-[11px] text-[var(--text-secondary)] outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {activeHabits.length === 0 ? (
        <p className="text-xs text-[var(--text-secondary)]">
          No active habits recorded for {effectiveDate}.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {activeHabits.map((habit) => {
            const entry = dayEntries[habit.id];
            const status = entry
              ? deriveHabitLogStatus(entry)
              : { completed: false, stretched: false };
            const metMin = status.completed;
            const metStretch = status.stretched && habit.type !== "boolean";
            const currentVal = entry?.value ?? 0;

            return (
              <div key={habit.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleTapHabit(habit)}
                  className={`group flex min-h-[38px] items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition active:scale-[0.98] ${
                    metStretch
                      ? "border-emerald-400/60 bg-emerald-500/20 text-[var(--tone-green)]"
                      : metMin
                      ? "border-emerald-500/40 bg-emerald-500/10 text-[var(--tone-green)]"
                      : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-emerald-500/40"
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-md border ${
                      metMin
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-[var(--border-default)]"
                    }`}
                  >
                    {metMin ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <Plus className="h-2.5 w-2.5 text-[var(--text-secondary)]" />
                    )}
                  </span>

                  <span>{habit.title}</span>

                  {habit.type !== "boolean" && (
                    <span className="font-mono-num text-[11px] opacity-80">
                      {currentVal}/
                      {entry?.minTargetSnapshot ?? habit.minTarget} {habit.unit}
                    </span>
                  )}

                  {metStretch && (
                    <Sparkles className="h-3.5 w-3.5 text-[var(--tone-green)]" />
                  )}
                </button>

                {habit.type !== "boolean" && (
                  <>
                    <button
                      type="button"
                      disabled={currentVal <= 0}
                      onClick={() =>
                        setHabitLogValue(
                          effectiveDate,
                          habit,
                          Math.max(0, currentVal - 1),
                          entry?.note
                        ).catch(() => {})
                      }
                      aria-label={`Subtract 1 ${habit.unit} from ${habit.title}`}
                      className="flex min-h-[38px] min-w-[34px] items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-2 text-[var(--text-secondary)] transition hover:border-amber-500/40 hover:text-[var(--text-primary)] disabled:opacity-40"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        incrementHabitLogValue(effectiveDate, habit, 1).catch(
                          () => {}
                        )
                      }
                      aria-label={`Add 1 ${habit.unit} to ${habit.title}`}
                      className="min-h-[38px] min-w-[36px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono-num text-[11px] font-semibold text-[var(--text-secondary)] transition hover:border-emerald-500/40 hover:text-[var(--tone-green)]"
                    >
                      +1
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setLoggingHabit(habit)}
                  aria-label={`Edit log for ${habit.title} on ${effectiveDate}`}
                  className="flex min-h-[38px] min-w-[34px] items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-2 text-[var(--text-secondary)] transition hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <HabitLogEditorModal
        habit={loggingHabit}
        dateKey={effectiveDate}
        existingLog={loggingHabit ? dayEntries[loggingHabit.id] : undefined}
        onClose={() => setLoggingHabit(null)}
        onSave={async (dk, h, val, note) => setHabitLogValue(dk, h, val, note)}
      />
    </section>
  );
}
