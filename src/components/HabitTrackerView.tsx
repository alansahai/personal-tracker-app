"use client";

import React, { useMemo, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import {
  computeStreaks,
  countCompletedDaysInYear,
  deriveHabitLogStatus,
  formatScheduleLabel,
} from "@/lib/scoring";
import { toLocalDateKey } from "@/lib/dates";
import { Habit, HabitSchedule, HabitType } from "@/types/tracker";
import { ModalDialog } from "./ModalDialog";
import { PageBanner } from "./PageBanner";
import { HabitLogEditorModal } from "./HabitLogEditorModal";
import { startFocusSession } from "./FocusTimerBanner";
import {
  Archive,
  ArchiveRestore,
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  Edit3,
  Flame,
  Minus,
  Pin,
  Plus,
  ShieldAlert,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
} from "lucide-react";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_SHORT = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function HabitTrackerView() {
  const {
    habits,
    logsByDate,
    restDaysByDate,
    selectedYear,
    addHabit,
    updateHabit,
    toggleArchiveHabit,
    deleteHabit,
    setHabitLogValue,
    incrementHabitLogValue,
  } = useTracker();

  const [selectedDate, setSelectedDate] = useState<string>(
    toLocalDateKey(new Date())
  );
  const [showArchived, setShowArchived] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<HabitType>("boolean");
  const [unit, setUnit] = useState("pages");
  const [minTarget, setMinTarget] = useState("3");
  const [stretchTarget, setStretchTarget] = useState("10");
  const [startDate, setStartDate] = useState(toLocalDateKey(new Date()));
  const [scheduleKind, setScheduleKind] =
    useState<HabitSchedule["kind"]>("daily");
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [timesPerWeek, setTimesPerWeek] = useState("3");
  const [pinned, setPinned] = useState(true);
  const [saving, setSaving] = useState(false);

  const [archiveTarget, setArchiveTarget] = useState<Habit | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Habit | null>(null);

  const [logTarget, setLogTarget] = useState<Habit | null>(null);

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived),
    [habits]
  );
  const archivedHabits = useMemo(
    () => habits.filter((h) => h.archived),
    [habits]
  );

  const openNewHabit = () => {
    setEditingHabit(null);
    setTitle("");
    setDescription("");
    setType("count");
    setUnit("pages");
    setMinTarget("3");
    setStretchTarget("10");
    setStartDate(toLocalDateKey(new Date()));
    setScheduleKind("daily");
    setWeekdays([1, 2, 3, 4, 5]);
    setTimesPerWeek("3");
    setPinned(true);
    setEditorOpen(true);
  };

  const openEditHabit = (h: Habit) => {
    setEditingHabit(h);
    setTitle(h.title);
    setDescription(h.description);
    setType(h.type);
    setUnit(h.unit);
    setMinTarget(String(h.minTarget));
    setStretchTarget(String(h.stretchTarget || h.minTarget));
    setStartDate(h.startDate);
    const sched = h.schedule || { kind: "daily" };
    setScheduleKind(sched.kind);
    if (sched.kind === "weekdays") setWeekdays(sched.days);
    if (sched.kind === "weekly_count") setTimesPerWeek(String(sched.timesPerWeek));
    setPinned(h.pinned);
    setEditorOpen(true);
  };

  const toggleWeekday = (d: number) => {
    setWeekdays((prev) => {
      if (prev.includes(d)) {
        return prev.length > 1 ? prev.filter((x) => x !== d) : prev;
      }
      return [...prev, d].sort((a, b) => a - b);
    });
  };

  const handleSaveHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const minNum =
        type === "boolean" ? 1 : Math.max(1, Number(minTarget) || 1);
      const stretchNum =
        type === "boolean"
          ? 1
          : Math.max(minNum, Number(stretchTarget) || minNum);
      const schedule: HabitSchedule =
        scheduleKind === "weekdays"
          ? { kind: "weekdays", days: weekdays.length > 0 ? weekdays : [1, 2, 3, 4, 5] }
          : scheduleKind === "weekly_count"
          ? {
              kind: "weekly_count",
              timesPerWeek: Math.min(7, Math.max(1, Number(timesPerWeek) || 3)),
            }
          : { kind: "daily" };

      const payload = {
        title: title.trim(),
        description: description.trim(),
        type,
        unit: type === "boolean" ? "day" : unit.trim() || "units",
        minTarget: minNum,
        stretchTarget: stretchNum,
        startDate: startDate || toLocalDateKey(new Date()),
        schedule,
        pinned,
      };
      if (editingHabit) {
        await updateHabit(editingHabit.id, payload);
      } else {
        await addHabit(payload);
      }
      setEditorOpen(false);
    } catch {
      // Global banner shows write failure
    } finally {
      setSaving(false);
    }
  };

  const openLogModal = (habit: Habit) => {
    setLogTarget(habit);
  };

  return (
    <div className="space-y-5">
      <PageBanner
        title={`Habits & Yearly Goals (${selectedYear})`}
        subtitle="Edit or log any date, archive to keep history, or delete unwanted habits permanently."
        icon={
          <CalendarCheck2 className="h-4 w-4 shrink-0 text-[var(--tone-green)]" />
        }
        actions={
          <div className="grid w-full grid-cols-[1fr_auto] gap-2 sm:flex sm:w-auto sm:items-center">
            <input
              type="date"
              aria-label="Log date"
              value={selectedDate}
              onChange={(e) =>
                setSelectedDate(e.target.value || toLocalDateKey(new Date()))
              }
              className="min-h-[38px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-xs outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={openNewHabit}
              className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
            >
              <Plus className="h-4 w-4" />
              New Habit
            </button>
          </div>
        }
      />

      {activeHabits.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center">
          <p className="text-sm font-medium">No active habits yet.</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Add your first commitment to start filling your contribution
            heatmap.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {activeHabits.map((habit) => {
            const entry = logsByDate[selectedDate]?.[habit.id];
            const streaks = computeStreaks(
              habits,
              logsByDate,
              habit.id,
              toLocalDateKey(new Date()),
              restDaysByDate
            );
            const yearly = countCompletedDaysInYear(
              selectedYear,
              habits,
              logsByDate,
              habit.id
            );
            const status = entry
              ? deriveHabitLogStatus(entry)
              : { completed: false, stretched: false };
            const metMin = status.completed;
            const metStretch = status.stretched && habit.type !== "boolean";
            const displayMin = entry?.minTargetSnapshot ?? habit.minTarget;

            return (
              <article
                key={habit.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 transition hover:border-[var(--text-secondary)]/50 sm:p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-semibold">
                          {habit.title}
                        </h3>
                        {habit.pinned && (
                          <Pin className="h-3.5 w-3.5 shrink-0 text-[var(--tone-green)]" />
                        )}
                      </div>
                      {habit.description && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                          {habit.description}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditHabit(habit)}
                        aria-label={`Edit ${habit.title}`}
                        className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setArchiveTarget(habit)}
                        aria-label={`Archive ${habit.title}`}
                        className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-amber-500/10 hover:text-[var(--tone-amber)]"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(habit)}
                        aria-label={`Delete ${habit.title}`}
                        className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-rose-500/10 hover:text-[var(--tone-rose)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1 font-mono-num text-[var(--tone-green)]">
                      <Flame className="h-3.5 w-3.5" />
                      {streaks.current}d streak
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <Trophy className="h-3.5 w-3.5 text-[var(--tone-amber)]" />
                      Best {streaks.longest}d
                    </span>
                    <span className="font-mono-num">
                      {yearly.completedDays}/{yearly.daysInYear} days (
                      {selectedYear})
                    </span>
                    {habit.type !== "boolean" && (
                      <span className="font-mono-num">
                        Total: {yearly.totalUnits} {habit.unit}
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-canvas)] px-2 py-0.5">
                      <CalendarDays className="h-3 w-3" />
                      {formatScheduleLabel(habit)}
                    </span>
                    <span className="rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 font-mono-num">
                      Start: {habit.startDate}
                    </span>
                    {habit.type !== "boolean" && (
                      <>
                        <span className="rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 font-mono-num">
                          Min: {habit.minTarget} {habit.unit}
                        </span>
                        {habit.stretchTarget > habit.minTarget && (
                          <span className="rounded-md bg-amber-500/10 px-2 py-0.5 font-mono-num text-[var(--tone-amber)]">
                            Stretch: {habit.stretchTarget} {habit.unit}
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  {entry?.note && (
                    <p className="mt-2 rounded-lg bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]">
                      &ldquo;{entry.note}&rdquo;
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border-muted)] pt-3">
                  <span className="font-mono-num text-xs text-[var(--text-secondary)]">
                    {habit.type === "boolean"
                      ? metMin
                        ? "Completed"
                        : "Pending"
                      : `${entry?.value ?? 0} / ${displayMin} ${habit.unit}`}
                  </span>

                  {habit.type === "boolean" ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setHabitLogValue(
                            selectedDate,
                            habit,
                            metMin ? 0 : 1,
                            entry?.note || ""
                          ).catch(() => {})
                        }
                        className={`flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                          metMin
                            ? "bg-emerald-600 text-white hover:bg-emerald-500"
                            : "border border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-emerald-500/50"
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {metMin ? "Logged" : "Mark Done"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openLogModal(habit)}
                        aria-label={`Edit entry for ${habit.title}`}
                        className="flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-emerald-500/50 hover:text-[var(--text-primary)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {habit.type === "duration" && (
                        <button
                          type="button"
                          onClick={() =>
                            startFocusSession({
                              targetType: "habit",
                              targetId: habit.id,
                              targetTitle: habit.title,
                              targetDateKey: selectedDate,
                              minutes: habit.minTarget,
                            })
                          }
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--tone-sky)] hover:border-[var(--tone-sky)]"
                        >
                          <Timer className="h-3.5 w-3.5" />
                          Focus
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={(entry?.value ?? 0) <= 0}
                        onClick={() =>
                          setHabitLogValue(
                            selectedDate,
                            habit,
                            Math.max(0, (entry?.value ?? 0) - 1),
                            entry?.note
                          ).catch(() => {})
                        }
                        aria-label={`Subtract 1 ${habit.unit} from ${habit.title}`}
                        className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-1.5 text-[var(--text-secondary)] hover:border-amber-500/50 disabled:opacity-40"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          incrementHabitLogValue(selectedDate, habit, 1).catch(
                            () => {}
                          )
                        }
                        aria-label={`Add 1 ${habit.unit} to ${habit.title}`}
                        className="min-h-[36px] min-w-[38px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono-num text-xs font-semibold hover:border-emerald-500/50"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        onClick={() => openLogModal(habit)}
                        className={`flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                          metStretch
                            ? "bg-emerald-700 text-white"
                            : metMin
                            ? "bg-emerald-600 text-white"
                            : "border border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-emerald-500/50"
                        }`}
                      >
                        {metStretch ? (
                          <Sparkles className="h-3.5 w-3.5" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        {entry ? "Update Log" : "Log Progress"}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {archivedHabits.length > 0 && (
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="flex w-full items-center justify-between text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <span>Archived Habits ({archivedHabits.length})</span>
            <span>{showArchived ? "Hide" : "Show"}</span>
          </button>

          {showArchived && (
            <div className="mt-3 space-y-2">
              {archivedHabits.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium">{h.title}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Active {h.startDate} → {h.archivedAt || "archived"} ·
                      History preserved
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleArchiveHabit(h.id, false).catch(() => {})}
                      className="flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--border-default)] px-2.5 py-1 text-xs hover:border-emerald-500/40"
                    >
                      <ArchiveRestore className="h-3.5 w-3.5" />
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(h)}
                      aria-label={`Delete ${h.title}`}
                      className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-[var(--border-default)] p-1.5 text-[var(--text-secondary)] hover:border-rose-500/40 hover:text-[var(--tone-rose)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <ModalDialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingHabit ? "Edit Habit" : "Create Habit"}
      >
        <form onSubmit={handleSaveHabit} className="space-y-4">
          <div>
            <label
              htmlFor="habit-title"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Habit Name
            </label>
            <input
              id="habit-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Read a book daily"
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor="habit-desc"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Description / Rule
            </label>
            <input
              id="habit-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Minimum 3 pages before sleep"
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor="habit-start"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Start Date
            </label>
            <input
              id="habit-start"
              type="date"
              required
              value={startDate}
              onChange={(e) =>
                setStartDate(e.target.value || toLocalDateKey(new Date()))
              }
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
            />
          </div>

          {/* Schedule Picker */}
          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">
              Schedule
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "daily", label: "Daily" },
                  { id: "weekdays", label: "Specific Days" },
                  { id: "weekly_count", label: "N / Week" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScheduleKind(opt.id)}
                  className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                    scheduleKind === opt.id
                      ? "border-emerald-500 bg-emerald-500/15 text-[var(--tone-green)]"
                      : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {scheduleKind === "weekdays" && (
              <div className="grid grid-cols-7 gap-1">
                {WEEKDAY_LABELS.map((lbl, idx) => {
                  const selected = weekdays.includes(idx);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => toggleWeekday(idx)}
                      aria-label={lbl}
                      aria-pressed={selected}
                      className={`min-h-[36px] rounded-lg border py-1.5 text-[11px] font-medium ${
                        selected
                          ? "border-emerald-500 bg-emerald-500/15 text-[var(--tone-green)]"
                          : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                      }`}
                    >
                      <span className="sm:hidden">{WEEKDAY_SHORT[idx]}</span>
                      <span className="hidden sm:inline">{lbl}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {scheduleKind === "weekly_count" && (
              <div>
                <label
                  htmlFor="habit-weekly-count"
                  className="mb-1 block text-[11px] text-[var(--text-secondary)]"
                >
                  Target days per Mon–Sun week (1–7)
                </label>
                <input
                  id="habit-weekly-count"
                  type="number"
                  min={1}
                  max={7}
                  value={timesPerWeek}
                  onChange={(e) => setTimesPerWeek(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
                />
              </div>
            )}
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Tracking Type
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "boolean", label: "Yes / No" },
                  { id: "count", label: "Count" },
                  { id: "duration", label: "Minutes" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setType(opt.id);
                    if (opt.id === "duration") setUnit("mins");
                    if (opt.id === "count" && unit === "mins") setUnit("pages");
                  }}
                  className={`min-h-[38px] rounded-xl border px-2 py-2 text-xs font-medium transition sm:px-3 ${
                    type === opt.id
                      ? "border-emerald-500 bg-emerald-500/15 text-[var(--tone-green)]"
                      : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {type !== "boolean" && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-1">
                <label
                  htmlFor="habit-unit"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Unit
                </label>
                <input
                  id="habit-unit"
                  type="text"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="pages"
                  className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label
                  htmlFor="habit-min"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Min Target
                </label>
                <input
                  id="habit-min"
                  type="number"
                  min={1}
                  required
                  value={minTarget}
                  onChange={(e) => setMinTarget(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label
                  htmlFor="habit-stretch"
                  className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Stretch Goal
                </label>
                <input
                  id="habit-stretch"
                  type="number"
                  min={1}
                  required
                  value={stretchTarget}
                  onChange={(e) => setStretchTarget(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2.5 text-xs">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="h-4 w-4 rounded"
            />
            <span>Pin to GitHub-style Dashboard</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="rounded-xl border border-[var(--border-default)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {saving
                ? "Saving..."
                : editingHabit
                ? "Save Changes"
                : "Create Habit"}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={archiveTarget !== null}
        onClose={() => setArchiveTarget(null)}
        title="Archive Habit?"
        maxWidthClass="max-w-md"
      >
        {archiveTarget && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-[var(--tone-amber)]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Archiving keeps all past streak history for{" "}
                <strong>{archiveTarget.title}</strong> intact starting today.
                If you want it completely removed instead, use the Delete button
                in Habits.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setArchiveTarget(null)}
                className="rounded-xl border border-[var(--border-default)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
              >
                Keep Active
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await toggleArchiveHabit(archiveTarget.id, true);
                    setArchiveTarget(null);
                  } catch {
                    // Banner shows error
                  }
                }}
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500"
              >
                Archive Habit
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      <ModalDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete Habit Permanently?"
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-[var(--tone-rose)]">
              <Trash2 className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Deleting <strong>{deleteTarget.title}</strong> removes this habit
                from the overall tracker and your heatmap. You can click Undo right
                afterwards, or archive it instead to keep your past history.
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setDeleteTarget(null)}
                className="min-h-[38px] rounded-xl border border-[var(--border-default)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
              >
                Cancel
              </button>
              {!deleteTarget.archived && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await toggleArchiveHabit(deleteTarget.id, true);
                      setDeleteTarget(null);
                    } catch {
                      // Banner shows error
                    }
                  }}
                  className="min-h-[38px] rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-[var(--tone-amber)] hover:bg-amber-500/20"
                >
                  Archive Instead
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  try {
                    await deleteHabit(deleteTarget.id);
                    setDeleteTarget(null);
                  } catch {
                    // Banner shows error
                  }
                }}
                className="min-h-[38px] rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Delete Habit
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      <HabitLogEditorModal
        habit={logTarget}
        dateKey={selectedDate}
        existingLog={logTarget ? logsByDate[selectedDate]?.[logTarget.id] : undefined}
        onClose={() => setLogTarget(null)}
        onSave={async (dk, h, val, note) => setHabitLogValue(dk, h, val, note)}
      />
    </div>
  );
}
