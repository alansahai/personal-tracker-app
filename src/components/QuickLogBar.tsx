"use client";

import React, { useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { toLocalDateKey } from "@/lib/dates";
import { Habit } from "@/types/tracker";
import { ModalDialog } from "./ModalDialog";
import { Check, Flame, Plus, Sparkles, Zap } from "lucide-react";

export function QuickLogBar() {
  const { habits, logsByDate, logHabitForDate } = useTracker();
  const todayKey = toLocalDateKey(new Date());
  const todayEntries = logsByDate[todayKey]?.entries || {};

  const activeHabits = habits.filter((h) => !h.archived);

  const [loggingHabit, setLoggingHabit] = useState<Habit | null>(null);
  const [valueInput, setValueInput] = useState<string>("0");
  const [noteInput, setNoteInput] = useState<string>("");
  const [saving, setSaving] = useState(false);

  const handleTapHabit = async (habit: Habit) => {
    const existing = todayEntries[habit.id];
    if (habit.type === "boolean") {
      await logHabitForDate(todayKey, habit.id, {
        completed: !(existing?.completed ?? false),
        value: existing?.completed ? 0 : 1,
        note: existing?.note || "",
      });
      return;
    }

    setLoggingHabit(habit);
    setValueInput(String(existing?.value ?? habit.minTarget));
    setNoteInput(existing?.note ?? "");
  };

  const handleSaveQuant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loggingHabit) return;
    setSaving(true);
    try {
      const numeric = Math.max(0, Number(valueInput) || 0);
      await logHabitForDate(todayKey, loggingHabit.id, {
        completed: numeric >= loggingHabit.minTarget,
        value: numeric,
        note: noteInput.trim(),
      });
      setLoggingHabit(null);
    } finally {
      setSaving(false);
    }
  };

  if (activeHabits.length === 0) return null;

  return (
    <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold">5-Second Quick Log · Today</h2>
        </div>
        <span className="font-mono-num text-xs text-[var(--text-secondary)]">
          {todayKey}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {activeHabits.map((habit) => {
          const entry = todayEntries[habit.id];
          const metMin =
            entry &&
            (habit.type === "boolean"
              ? entry.completed
              : entry.completed && entry.value >= habit.minTarget);
          const metStretch =
            entry &&
            metMin &&
            habit.type !== "boolean" &&
            habit.stretchTarget > habit.minTarget &&
            entry.value >= habit.stretchTarget;

          return (
            <button
              key={habit.id}
              type="button"
              onClick={() => handleTapHabit(habit)}
              className={`group flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition active:scale-[0.98] ${
                metStretch
                  ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-300"
                  : metMin
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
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
                  {entry?.value ?? 0}/{habit.minTarget} {habit.unit}
                </span>
              )}

              {metStretch && <Sparkles className="h-3.5 w-3.5 text-emerald-300" />}
            </button>
          );
        })}
      </div>

      {/* Quantitative Quick Log Dialog */}
      <ModalDialog
        open={loggingHabit !== null}
        onClose={() => setLoggingHabit(null)}
        title={loggingHabit ? `Log · ${loggingHabit.title}` : "Log Habit"}
      >
        {loggingHabit && (
          <form onSubmit={handleSaveQuant} className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs">
              <span>
                Minimum:{" "}
                <strong className="font-mono-num text-emerald-400">
                  {loggingHabit.minTarget} {loggingHabit.unit}
                </strong>
              </span>
              {loggingHabit.stretchTarget > loggingHabit.minTarget && (
                <span className="flex items-center gap-1">
                  <Flame className="h-3.5 w-3.5 text-amber-400" />
                  Stretch:{" "}
                  <strong className="font-mono-num text-amber-300">
                    {loggingHabit.stretchTarget} {loggingHabit.unit}
                  </strong>
                </span>
              )}
            </div>

            <div>
              <label
                htmlFor="quick-log-value"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Completed ({loggingHabit.unit})
              </label>
              <input
                id="quick-log-value"
                type="number"
                min={0}
                step="any"
                autoFocus
                required
                value={valueInput}
                onChange={(e) => setValueInput(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-mono-num text-base outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="quick-log-note"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Optional note (e.g., book title, session focus)
              </label>
              <input
                id="quick-log-note"
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="What did you work on?"
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setLoggingHabit(null)}
                className="rounded-xl border border-[var(--border-default)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save Commit"}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>
    </section>
  );
}
