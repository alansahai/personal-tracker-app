"use client";

import React, { useEffect, useState } from "react";
import { Habit, HabitLog } from "@/types/tracker";
import { formatDisplayDate } from "@/lib/dates";
import { ModalDialog } from "./ModalDialog";
import { CheckCircle2, Circle, Flame, Minus, Plus, Sparkles } from "lucide-react";

interface HabitLogEditorModalProps {
  habit: Habit | null;
  dateKey: string;
  existingLog?: HabitLog;
  onClose: () => void;
  onSave: (
    dateKey: string,
    habit: Habit,
    value: number,
    note: string
  ) => Promise<void>;
}

/**
 * Unified habit log editor used across Portfolio (QuickLogBar + Heatmap),
 * Today view, and the Habits tracker. Intentionally contains NO habit deletion
 * controls so everyday log edits cannot accidentally remove a habit.
 */
export function HabitLogEditorModal({
  habit,
  dateKey,
  existingLog,
  onClose,
  onSave,
}: HabitLogEditorModalProps) {
  const [valueInput, setValueInput] = useState("0");
  const [noteInput, setNoteInput] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!habit) return;
    if (habit.type === "boolean") {
      const isDone = existingLog ? existingLog.value >= 1 : false;
      setValueInput(isDone ? "1" : "0");
    } else {
      setValueInput(String(existingLog?.value ?? habit.minTarget));
    }
    setNoteInput(existingLog?.note ?? "");
  }, [habit, dateKey, existingLog]);

  const numericValue = Math.max(0, Number(valueInput) || 0);
  const minTarget = existingLog?.minTargetSnapshot ?? habit?.minTarget ?? 1;
  const stretchTarget =
    existingLog?.stretchTargetSnapshot ??
    Math.max(minTarget, habit?.stretchTarget ?? minTarget);

  const adjustValue = (delta: number) => {
    const next = Math.max(0, numericValue + delta);
    setValueInput(String(next));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!habit) return;
    setSaving(true);
    try {
      const finalValue =
        habit.type === "boolean"
          ? numericValue >= 1
            ? 1
            : 0
          : Math.max(0, Number(valueInput) || 0);
      await onSave(dateKey, habit, finalValue, noteInput.trim());
      onClose();
    } catch {
      // Global banner displays Firestore write failure
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={habit !== null}
      onClose={onClose}
      title={habit ? `Update Entry · ${habit.title}` : "Update Entry"}
    >
      {habit && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs">
            <span className="text-[var(--text-secondary)]">
              Date:{" "}
              <strong className="font-mono-num text-[var(--text-primary)]">
                {formatDisplayDate(dateKey)} ({dateKey})
              </strong>
            </span>
            {habit.type !== "boolean" && (
              <span className="flex items-center gap-2">
                <span>
                  Min{" "}
                  <strong className="font-mono-num text-[var(--tone-green)]">
                    {minTarget}
                  </strong>
                </span>
                {stretchTarget > minTarget && (
                  <span className="inline-flex items-center gap-1">
                    <Flame className="h-3.5 w-3.5 text-[var(--tone-amber)]" />
                    Stretch{" "}
                    <strong className="font-mono-num text-[var(--tone-amber)]">
                      {stretchTarget}
                    </strong>
                  </span>
                )}
              </span>
            )}
          </div>

          {habit.type === "boolean" ? (
            <div className="space-y-2">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Completion Status
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setValueInput("1")}
                  className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    numericValue >= 1
                      ? "border-emerald-500 bg-emerald-500/15 text-[var(--tone-green)]"
                      : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Done
                </button>
                <button
                  type="button"
                  onClick={() => setValueInput("0")}
                  className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                    numericValue === 0
                      ? "border-amber-500/60 bg-amber-500/10 text-[var(--tone-amber)]"
                      : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Circle className="h-4 w-4" />
                  Not Done
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="shared-habit-log-val"
                  className="text-xs font-medium text-[var(--text-secondary)]"
                >
                  Completed ({habit.unit})
                </label>
                {numericValue >= stretchTarget && stretchTarget > minTarget ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--tone-green)]">
                    <Sparkles className="h-2.5 w-2.5" />
                    Stretch Reached
                  </span>
                ) : numericValue >= minTarget ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--tone-green)]">
                    <CheckCircle2 className="h-2.5 w-2.5" />
                    Min Done
                  </span>
                ) : (
                  <span className="text-[10px] text-[var(--text-secondary)]">
                    Pending ({minTarget - numericValue} more to min)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => adjustValue(-1)}
                  aria-label={`Decrease ${habit.unit} by 1`}
                  className="flex min-h-[42px] min-w-[42px] shrink-0 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--tone-amber)] hover:text-[var(--text-primary)]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  id="shared-habit-log-val"
                  type="number"
                  min={0}
                  step="any"
                  autoFocus
                  required
                  value={valueInput}
                  onChange={(e) => setValueInput(e.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-center font-mono-num text-base outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => adjustValue(1)}
                  aria-label={`Increase ${habit.unit} by 1`}
                  className="flex min-h-[42px] min-w-[42px] shrink-0 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--tone-green)] hover:border-emerald-500/60"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => adjustValue(5)}
                  aria-label={`Increase ${habit.unit} by 5`}
                  className="flex min-h-[42px] shrink-0 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 font-mono-num text-xs font-semibold text-[var(--tone-green)] hover:border-emerald-500/60"
                >
                  +5
                </button>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="shared-habit-log-note"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Note (e.g., extra GitHub commits, book chapter, session details)
            </label>
            <input
              id="shared-habit-log-note"
              type="text"
              maxLength={1000}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Optional context..."
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-xl border border-[var(--border-default)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Update"}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
