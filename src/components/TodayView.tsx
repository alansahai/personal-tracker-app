"use client";

import React, { useMemo, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import {
  addCalendarDays,
  formatDisplayDate,
  getDeadlineStatus,
  isTaskAlertDue,
  toLocalDateKey,
} from "@/lib/dates";
import {
  deriveHabitLogStatus,
  formatScheduleLabel,
  isHabitDueOnDate,
} from "@/lib/scoring";
import {
  formatCalendarEventTimeRange,
  getCalendarEventsForDate,
} from "@/lib/calendar-events";
import { AppTabId, Habit, MAX_REST_DAYS_PER_MONTH } from "@/types/tracker";
import { ModalDialog } from "./ModalDialog";
import { DailyJournalEditor } from "./DailyJournalEditor";
import { startFocusSession } from "./FocusTimerBanner";
import {
  AlarmClock,
  ArrowRight,
  Cake,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ExternalLink,
  Flame,
  MoonStar,
  Plus,
  RefreshCw,
  Sparkles,
  SunMedium,
  Timer,
} from "lucide-react";

export function TodayView({
  onNavigate,
}: {
  onNavigate: (tab: AppTabId) => void;
}) {
  const {
    habits,
    logsByDate,
    restDays,
    restDaysByDate,
    toggleRestDay,
    tasks,
    projects,
    calendarEvents,
    googleCalendarStatus,
    calendarSyncing,
    syncGoogleCalendar,
    setHabitLogValue,
    incrementHabitLogValue,
    toggleTaskComplete,
    snoozeTask,
  } = useTracker();

  const projectNames = useMemo(
    () => new Map(projects.map((p) => [p.id, p.name])),
    [projects]
  );

  const todayKey = toLocalDateKey(new Date());
  const todayCalendarEvents = useMemo(
    () => getCalendarEventsForDate(calendarEvents, todayKey),
    [calendarEvents, todayKey]
  );
  const todayEntries = useMemo(
    () => logsByDate[todayKey] || {},
    [logsByDate, todayKey]
  );
  const isRestDay = Boolean(restDaysByDate[todayKey]);
  const restUsedThisMonth = restDays.filter((r) =>
    r.date.startsWith(todayKey.slice(0, 7))
  ).length;

  const dueHabits = useMemo(
    () =>
      habits.filter(
        (h) => !h.archived && isHabitDueOnDate(h, todayKey, logsByDate)
      ),
    [habits, todayKey, logsByDate]
  );

  const completedDueCount = useMemo(
    () =>
      dueHabits.filter((h) => {
        const entry = todayEntries[h.id];
        return entry ? deriveHabitLogStatus(entry).completed : false;
      }).length,
    [dueHabits, todayEntries]
  );

  const stretchCount = useMemo(
    () =>
      dueHabits.filter((h) => {
        const entry = todayEntries[h.id];
        return entry
          ? deriveHabitLogStatus(entry).stretched && h.type !== "boolean"
          : false;
      }).length,
    [dueHabits, todayEntries]
  );

  const progressPct =
    dueHabits.length > 0
      ? Math.round((completedDueCount / dueHabits.length) * 100)
      : 0;

  const urgentTasks = useMemo(
    () =>
      tasks
        .filter((t) => isTaskAlertDue(t, todayKey))
        .map((t) => ({ task: t, status: getDeadlineStatus(t.deadline, todayKey) }))
        .sort((a, b) => a.status.daysDiff - b.status.daysDiff),
    [tasks, todayKey]
  );

  const [loggingHabit, setLoggingHabit] = useState<Habit | null>(null);
  const [valueInput, setValueInput] = useState("0");
  const [noteInput, setNoteInput] = useState("");
  const [saving, setSaving] = useState(false);

  const openQuantLog = (habit: Habit) => {
    const existing = todayEntries[habit.id];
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
      await setHabitLogValue(todayKey, loggingHabit, numeric, noteInput.trim());
      setLoggingHabit(null);
    } catch {
      // Banner displays error
    } finally {
      setSaving(false);
    }
  };

  // SVG Ring math
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset =
    circumference - (Math.min(100, Math.max(0, progressPct)) / 100) * circumference;

  return (
    <div className="space-y-5">
      {/* Progress Ring Hero */}
      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <div
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Today's habit completion ${progressPct}%`}
              className="relative flex h-24 w-24 shrink-0 items-center justify-center"
            >
              <svg
                className="-rotate-90 h-24 w-24"
                viewBox="0 0 96 96"
                aria-hidden="true"
              >
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  stroke="var(--bg-subtle)"
                  strokeWidth="8"
                  fill="none"
                />
                <circle
                  cx="48"
                  cy="48"
                  r={radius}
                  stroke={isRestDay ? "var(--tone-sky)" : "var(--tone-green)"}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeOffset}
                  fill="none"
                  className="transition-all duration-300"
                />
              </svg>
              <span className="absolute font-mono-num text-lg font-bold">
                {progressPct}%
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <SunMedium className="h-4 w-4 shrink-0 text-[var(--tone-amber)]" />
                <h1 className="text-lg font-bold tracking-tight sm:text-xl">
                  Today
                </h1>
              </div>
              <p className="font-mono-num text-xs text-[var(--text-secondary)]">
                {formatDisplayDate(todayKey)}
              </p>
              <p className="mt-1.5 text-xs text-[var(--text-primary)]">
                <strong className="font-mono-num text-[var(--tone-green)]">
                  {completedDueCount} / {dueHabits.length}
                </strong>{" "}
                due habits done
                {stretchCount > 0 && (
                  <span className="ml-2 inline-flex items-center gap-1 font-mono-num text-[var(--tone-amber)]">
                    <Sparkles className="h-3 w-3" />
                    {stretchCount} stretch
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleRestDay(todayKey).catch(() => {})}
            className={`inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition sm:w-auto ${
              isRestDay
                ? "border-[var(--hm-rest-border)] bg-[var(--hm-rest)] text-[var(--tone-sky)]"
                : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <MoonStar className="h-3.5 w-3.5" />
            {isRestDay
              ? "Rest Day Active"
              : `Take Rest Day (${restUsedThisMonth}/${MAX_REST_DAYS_PER_MONTH})`}
          </button>
        </div>
      </section>

      {/* Due Habits */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">
            Due Habits ({dueHabits.length})
          </h2>
          <button
            type="button"
            onClick={() => onNavigate("habits")}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--tone-green)] hover:bg-[var(--bg-subtle)]"
          >
            All habits <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {dueHabits.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">
            No scheduled habits due today.
          </p>
        ) : (
          <div className="space-y-2">
            {dueHabits.map((habit) => {
              const entry = todayEntries[habit.id];
              const status = entry
                ? deriveHabitLogStatus(entry)
                : { completed: false, stretched: false };
              const minSnap = entry?.minTargetSnapshot ?? habit.minTarget;

              return (
                <div
                  key={habit.id}
                  className="flex flex-col gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">
                        {habit.title}
                      </span>
                      <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                        {formatScheduleLabel(habit)}
                      </span>
                      {status.stretched && habit.type !== "boolean" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--tone-green)]">
                          <Sparkles className="h-2.5 w-2.5" />
                          Stretch
                        </span>
                      )}
                    </div>
                    {habit.type !== "boolean" && (
                      <p className="mt-0.5 font-mono-num text-xs text-[var(--text-secondary)]">
                        {entry?.value ?? 0} / {minSnap} {habit.unit}
                      </p>
                    )}
                  </div>

                  {habit.type === "boolean" ? (
                    <button
                      type="button"
                      onClick={() =>
                        setHabitLogValue(
                          todayKey,
                          habit,
                          status.completed ? 0 : 1,
                          entry?.note || ""
                        ).catch(() => {})
                      }
                      className={`inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition sm:w-auto sm:shrink-0 ${
                        status.completed
                          ? "bg-emerald-600 text-white"
                          : "border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-emerald-500/40"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {status.completed ? "Done" : "Check In"}
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center justify-end gap-1.5 sm:shrink-0">
                      {habit.type === "duration" && (
                        <button
                          type="button"
                          onClick={() =>
                            startFocusSession({
                              targetType: "habit",
                              targetId: habit.id,
                              targetTitle: habit.title,
                              targetDateKey: todayKey,
                              minutes: habit.minTarget,
                            })
                          }
                          aria-label={`Start focus timer for ${habit.title}`}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--tone-sky)] hover:border-[var(--tone-sky)]"
                        >
                          <Timer className="h-3.5 w-3.5" />
                          Focus
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          incrementHabitLogValue(todayKey, habit, 1).catch(
                            () => {}
                          )
                        }
                        className="min-h-[36px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono-num text-xs font-semibold hover:border-emerald-500/40"
                      >
                        +1
                      </button>
                      <button
                        type="button"
                        onClick={() => openQuantLog(habit)}
                        className={`inline-flex min-h-[36px] items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold ${
                          status.completed
                            ? "bg-emerald-600 text-white"
                            : "border border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-emerald-500/40"
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Log
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Urgent Tasks */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-[var(--tone-sky)]" />
            <h2 className="text-sm font-semibold">
              Urgent Deadlines ({urgentTasks.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("tasks")}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--tone-green)] hover:bg-[var(--bg-subtle)]"
          >
            Planner <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {urgentTasks.length === 0 ? (
          <p className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <CheckCircle2 className="h-4 w-4 text-[var(--tone-green)]" />
            No overdue or 48-hour deadlines right now.
          </p>
        ) : (
          <div className="space-y-2">
            {urgentTasks.map(({ task, status }) => (
              <div
                key={task.id}
                className="flex flex-col gap-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{task.title}</p>
                  <p
                    className={`font-mono-num text-[11px] font-medium ${
                      status.urgency === "overdue"
                        ? "text-[var(--tone-rose)]"
                        : status.urgency === "today"
                        ? "text-[var(--tone-amber)]"
                        : "text-[var(--tone-sky)]"
                    }`}
                  >
                    {status.label} · {task.tag}
                    {task.isReminder ? " · Reminder" : ""}
                    {task.projectId &&
                    projectNames.get(task.projectId) &&
                    projectNames.get(task.projectId)?.toLowerCase() !==
                      task.tag.trim().toLowerCase()
                      ? ` · ${projectNames.get(task.projectId)}`
                      : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1.5 sm:shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      startFocusSession({
                        targetType: "task",
                        targetId: task.id,
                        targetTitle: task.title,
                        targetDateKey: todayKey,
                        minutes: 25,
                      })
                    }
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--border-default)] px-2.5 py-1 text-[11px] text-[var(--tone-sky)] hover:border-[var(--tone-sky)]"
                  >
                    <Timer className="h-3 w-3" />
                    25m
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      snoozeTask(task.id, addCalendarDays(todayKey, 1)).catch(
                        () => {}
                      )
                    }
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--border-default)] px-2.5 py-1 text-[11px] hover:border-[var(--tone-sky)]"
                  >
                    <AlarmClock className="h-3 w-3" />
                    +1d
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      toggleTaskComplete(task.id, true).catch(() => {})
                    }
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    Done
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {(googleCalendarStatus.connected || todayCalendarEvents.length > 0) && (
        <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 shrink-0 text-[var(--tone-sky)]" />
              <h2 className="text-sm font-semibold">
                Today&apos;s Calendar, Birthdays &amp; Festivals ({todayCalendarEvents.length})
              </h2>
            </div>
            <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
              <button
                type="button"
                disabled={calendarSyncing}
                onClick={() => syncGoogleCalendar(false).catch(() => {})}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[var(--border-default)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${calendarSyncing ? "animate-spin" : ""}`}
                />
                {calendarSyncing ? "Syncing..." : "Sync"}
              </button>
              <button
                type="button"
                onClick={() => onNavigate("tasks")}
                className="inline-flex min-h-[30px] items-center gap-1 text-xs font-medium text-[var(--tone-sky)] hover:underline"
              >
                All Dates
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {todayCalendarEvents.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-default)] px-4 py-4 text-center text-xs text-[var(--text-secondary)]">
              No Google Calendar events, birthdays, or festivals scheduled for today.
            </p>
          ) : (
            <div className="space-y-2">
              {todayCalendarEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-col gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {ev.isBirthday ? (
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-[var(--tone-amber)]">
                        <Cake className="h-4 w-4" />
                      </span>
                    ) : ev.isHoliday ? (
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-[var(--tone-green)]">
                        <Sparkles className="h-4 w-4" />
                      </span>
                    ) : (
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-[var(--tone-sky)]">
                        <Calendar className="h-4 w-4" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--text-primary)]">
                        {ev.title}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {formatCalendarEventTimeRange(ev)} · {ev.calendarName}
                        {ev.location ? ` · ${ev.location}` : ""}
                      </p>
                    </div>
                  </div>
                  {ev.htmlLink && (
                    <a
                      href={ev.htmlLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center justify-end gap-1 text-[11px] font-medium text-[var(--tone-sky)] hover:underline"
                    >
                      Open Event
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <DailyJournalEditor dateKey={todayKey} compact />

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
                <strong className="font-mono-num text-[var(--tone-green)]">
                  {loggingHabit.minTarget} {loggingHabit.unit}
                </strong>
              </span>
              {loggingHabit.stretchTarget > loggingHabit.minTarget && (
                <span className="flex items-center gap-1">
                  <Flame className="h-3.5 w-3.5 text-[var(--tone-amber)]" />
                  Stretch:{" "}
                  <strong className="font-mono-num text-[var(--tone-amber)]">
                    {loggingHabit.stretchTarget} {loggingHabit.unit}
                  </strong>
                </span>
              )}
            </div>

            <div>
              <label
                htmlFor="today-log-val"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Completed ({loggingHabit.unit})
              </label>
              <input
                id="today-log-val"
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
                htmlFor="today-log-note"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Optional note
              </label>
              <input
                id="today-log-note"
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Details or context"
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex justify-end gap-2">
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
    </div>
  );
}
