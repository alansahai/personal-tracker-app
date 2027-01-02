"use client";

import React, { useMemo, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import {
  addCalendarDays,
  formatShortDate,
  getDeadlineStatus,
  toLocalDateKey,
} from "@/lib/dates";
import { PlannerTask } from "@/types/tracker";
import { PageBanner } from "./PageBanner";
import { startFocusSession } from "./FocusTimerBanner";
import {
  formatReminderLeadLabel,
  PRIORITY_BADGE,
  TaskEditorModal,
} from "./TaskEditorModal";
import { CalendarEventCreatorModal } from "./CalendarEventCreatorModal";
import { generateTasksIcs } from "@/lib/ics";
import { triggerFileDownload } from "@/lib/download";
import {
  formatCalendarEventTimeRange,
  getCalendarEventsForDate,
  getCalendarEventsInMonth,
  getUpcomingCalendarEvents,
  sortCalendarEvents,
} from "@/lib/calendar-events";
import {
  AlarmClock,
  Bell,
  Cake,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Circle,
  Download,
  Edit3,
  ExternalLink,
  FolderGit2,
  ListTodo,
  Mail,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Sparkles,
  Timer,
  Trash2,
} from "lucide-react";

type CalendarRangeMode = "14d" | "30d" | "month" | "year" | "past" | "date";
type CalendarTypeFilter = "all" | "events" | "gmail" | "birthdays" | "holidays";

export function TaskPlannerView({
  onOpenSettings,
}: {
  onOpenSettings?: () => void;
} = {}) {
  const {
    tasks,
    projects,
    calendarEvents,
    googleCalendarStatus,
    calendarSyncing,
    syncGoogleCalendar,
    toggleTaskComplete,
    snoozeTask,
    toggleSubtask,
    deleteTask,
  } = useTracker();

  const [tab, setTab] = useState<"active" | "completed">("active");
  const [scopeFilter, setScopeFilter] = useState<string>("all");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<PlannerTask | null>(null);
  const [defaultReminder, setDefaultReminder] = useState(false);
  const [eventCreatorOpen, setEventCreatorOpen] = useState(false);

  const todayKey = toLocalDateKey(new Date());
  const [calRange, setCalRange] = useState<CalendarRangeMode>("14d");
  const [calMonth, setCalMonth] = useState(() => todayKey.slice(0, 7));
  const [calDate, setCalDate] = useState(() => todayKey);
  const [calType, setCalType] = useState<CalendarTypeFilter>("all");
  const [calQuery, setCalQuery] = useState("");

  const rangedCalendarEvents = useMemo(() => {
    switch (calRange) {
      case "14d":
        return getUpcomingCalendarEvents(calendarEvents, todayKey, 14);
      case "30d":
        return getUpcomingCalendarEvents(calendarEvents, todayKey, 30);
      case "month":
        return getCalendarEventsInMonth(calendarEvents, calMonth);
      case "year":
        return getUpcomingCalendarEvents(calendarEvents, todayKey, 365);
      case "past":
        return sortCalendarEvents(
          calendarEvents.filter((e) => e.endDate < todayKey)
        ).reverse();
      case "date":
        return getCalendarEventsForDate(calendarEvents, calDate || todayKey);
    }
  }, [calendarEvents, calRange, todayKey, calMonth, calDate]);

  const calendarCounts = useMemo(() => {
    let birthdays = 0;
    let holidays = 0;
    let gmail = 0;
    let regular = 0;
    for (const ev of rangedCalendarEvents) {
      if (ev.isBirthday) birthdays++;
      else if (ev.isHoliday) holidays++;
      else if (ev.isFromGmail) gmail++;
      else regular++;
    }
    return {
      all: rangedCalendarEvents.length,
      events: regular,
      gmail,
      birthdays,
      holidays,
    };
  }, [rangedCalendarEvents]);

  const filteredCalendarEvents = useMemo(() => {
    const q = calQuery.trim().toLowerCase();
    return rangedCalendarEvents.filter((ev) => {
      if (calType === "birthdays" && !ev.isBirthday) return false;
      if (calType === "holidays" && (!ev.isHoliday || ev.isBirthday))
        return false;
      if (calType === "gmail" && (!ev.isFromGmail || ev.isBirthday || ev.isHoliday))
        return false;
      if (
        calType === "events" &&
        (ev.isBirthday || ev.isHoliday || ev.isFromGmail)
      )
        return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.calendarName.toLowerCase().includes(q) ||
        ev.location.toLowerCase().includes(q)
      );
    });
  }, [rangedCalendarEvents, calType, calQuery]);

  const projectNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of projects) {
      map[p.id] = p.name;
    }
    return map;
  }, [projects]);

  const filteredTasks = useMemo(() => {
    const list = tasks
      .filter((t) => (tab === "active" ? !t.completed : t.completed))
      .filter((t) => {
        if (scopeFilter === "all") return true;
        if (scopeFilter === "personal") return !t.projectId;
        if (scopeFilter === "reminders") return Boolean(t.isReminder);
        return t.projectId === scopeFilter;
      });
    return [...list].sort((a, b) => a.deadline.localeCompare(b.deadline));
  }, [tasks, tab, scopeFilter]);

  const openNewTask = (reminder = false) => {
    setEditingTask(null);
    setDefaultReminder(reminder);
    setEditorOpen(true);
  };

  const openEditTask = (t: PlannerTask) => {
    setEditingTask(t);
    setDefaultReminder(Boolean(t.isReminder));
    setEditorOpen(true);
  };

  return (
    <div className="space-y-5">
      <PageBanner
        title="Personal Task & Deadline Planner"
        subtitle="Track priority deadlines, project tasks, reminders with calendar alarms, and recurring deliverables."
        icon={
          <ListTodo className="h-4 w-4 shrink-0 text-[var(--tone-sky)]" />
        }
        actions={
          <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:items-center">
            <button
              type="button"
              disabled={tasks.filter((t) => !t.completed).length === 0}
              onClick={() => {
                const ics = generateTasksIcs(tasks, {
                  includeCompleted: false,
                  projectNamesById,
                });
                triggerFileDownload(
                  `alan-deadlines-${todayKey}.ics`,
                  ics,
                  "text/calendar;charset=utf-8"
                );
              }}
              title="Download active deadlines and reminders as an iCalendar (.ics) file"
              className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-emerald-500/40 disabled:opacity-50 sm:flex-initial"
            >
              <Download className="h-3.5 w-3.5 text-[var(--tone-sky)]" />
              Export .ics
            </button>

            <button
              type="button"
              onClick={() => openNewTask(true)}
              className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-[var(--tone-amber)] transition hover:bg-amber-500/20 sm:flex-initial"
            >
              <Bell className="h-3.5 w-3.5" />
              Reminder
            </button>

            <button
              type="button"
              onClick={() => openNewTask(false)}
              className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 sm:w-auto"
            >
              <Plus className="h-4 w-4" />
              New Deadline
            </button>
          </div>
        }
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 gap-2 sm:flex">
          {(
            [
              {
                id: "active",
                label: `Active (${tasks.filter((t) => !t.completed).length})`,
              },
              {
                id: "completed",
                label: `Completed (${tasks.filter((t) => t.completed).length})`,
              },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                tab === item.id
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] ring-1 ring-[var(--border-default)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <label
            htmlFor="planner-scope-filter"
            className="shrink-0 text-xs text-[var(--text-secondary)]"
          >
            Scope
          </label>
          <select
            id="planner-scope-filter"
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] sm:flex-initial"
          >
            <option value="all">All tasks &amp; projects</option>
            <option value="personal">Personal only</option>
            <option value="reminders">Reminders only</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                Project: {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredTasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center">
          <p className="text-sm font-medium">
            {tab === "active"
              ? "No active deadlines right now."
              : "No completed tasks yet."}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {tab === "active"
              ? "Add a priority task, reminder, or project deliverable to get in-app alerts."
              : "Ship your active tasks to see them archived here."}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredTasks.map((task) => {
            const status = getDeadlineStatus(task.deadline);
            const isSnoozed = Boolean(
              task.snoozedUntil && task.snoozedUntil > todayKey
            );
            const taskSubtasks = task.subtasks || [];
            const doneSubtasks = taskSubtasks.filter((s) => s.done).length;
            const projectName = task.projectId
              ? projectNamesById[task.projectId]
              : undefined;

            return (
              <div
                key={task.id}
                className="space-y-2.5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 transition hover:border-[var(--text-secondary)]/50 sm:p-5"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        toggleTaskComplete(task.id, !task.completed).catch(
                          () => {}
                        )
                      }
                      aria-label={
                        task.completed ? "Mark incomplete" : "Mark complete"
                      }
                      className="mt-0.5 flex min-h-[28px] min-w-[28px] shrink-0 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--tone-green)]"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="h-5 w-5 text-[var(--tone-green)]" />
                      ) : (
                        <Circle className="h-5 w-5" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <h3
                        className={`text-sm font-semibold leading-snug ${
                          task.completed
                            ? "line-through text-[var(--text-secondary)]"
                            : ""
                        }`}
                      >
                        {task.title}
                      </h3>
                      {task.description && (
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          {task.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <span
                    className={`inline-flex min-h-[22px] shrink-0 items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase leading-none ${PRIORITY_BADGE[task.priority]}`}
                  >
                    {task.priority}
                  </span>
                </div>

                {/* Metadata badges aligned consistently */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex min-h-[22px] items-center rounded-md border border-[var(--border-muted)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] font-medium leading-none text-[var(--text-secondary)]">
                    {task.tag}
                  </span>
                  {projectName && (
                    <span className="inline-flex min-h-[22px] items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium leading-none text-[var(--tone-green)]">
                      <FolderGit2 className="h-2.5 w-2.5" />
                      {projectName}
                    </span>
                  )}
                  {task.isReminder && (
                    <span className="inline-flex min-h-[22px] items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium leading-none text-[var(--tone-amber)]">
                      <Bell className="h-2.5 w-2.5" />
                      {formatReminderLeadLabel(task.reminderMinutesBefore)}
                    </span>
                  )}
                  {(task.googleEventId || task.syncToGoogleCalendar) && (
                    <span className="inline-flex min-h-[22px] items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium leading-none text-[var(--tone-sky)]">
                      <Calendar className="h-2.5 w-2.5" />
                      {task.googleEventId ? "GCal Synced" : "GCal"}
                    </span>
                  )}
                  {task.recurrence && task.recurrence !== "none" && (
                    <span className="inline-flex min-h-[22px] items-center gap-1 rounded-md border border-sky-500/20 bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] font-medium leading-none text-[var(--tone-sky)]">
                      <Repeat className="h-2.5 w-2.5" />
                      {task.recurrence}
                    </span>
                  )}
                  {isSnoozed && (
                    <span className="inline-flex min-h-[22px] items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium leading-none text-[var(--tone-amber)]">
                      <AlarmClock className="h-2.5 w-2.5" />
                      Snoozed → {task.snoozedUntil}
                    </span>
                  )}
                </div>

                {/* Subtasks checklist */}
                {taskSubtasks.length > 0 && (
                  <div className="space-y-1.5 border-l-2 border-[var(--border-default)] pl-3">
                    <p className="font-mono-num text-[10px] text-[var(--text-secondary)]">
                      Subtasks {doneSubtasks}/{taskSubtasks.length}
                    </p>
                    {taskSubtasks.map((st) => (
                      <label
                        key={st.id}
                        className="flex cursor-pointer items-center gap-2 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={st.done}
                          onChange={() =>
                            toggleSubtask(task.id, st.id).catch(() => {})
                          }
                          className="h-4 w-4 rounded accent-emerald-500"
                        />
                        <span
                          className={
                            st.done
                              ? "line-through text-[var(--text-secondary)]"
                              : ""
                          }
                        >
                          {st.title}
                        </span>
                      </label>
                    ))}
                  </div>
                )}

                {/* Unified deadline + footer actions row */}
                <div className="flex flex-col gap-2 border-t border-[var(--border-muted)] pt-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
                  <div className="inline-flex flex-wrap items-center gap-1.5">
                    <CalendarClock
                      className={`h-3.5 w-3.5 ${
                        task.completed
                          ? "text-[var(--text-secondary)]"
                          : status.urgency === "overdue"
                          ? "text-[var(--tone-rose)]"
                          : status.urgency === "today"
                          ? "text-[var(--tone-amber)]"
                          : status.urgency === "soon"
                          ? "text-[var(--tone-sky)]"
                          : "text-[var(--text-secondary)]"
                      }`}
                    />
                    <span className="font-mono-num text-[var(--text-secondary)]">
                      {formatShortDate(task.deadline.split("T")[0])}
                      {task.deadline.includes("T")
                        ? ` ${task.deadline.split("T")[1]}`
                        : ""}
                    </span>
                    {!task.completed && (
                      <span
                        className={`font-medium ${
                          status.urgency === "overdue"
                            ? "text-[var(--tone-rose)]"
                            : status.urgency === "today"
                            ? "text-[var(--tone-amber)]"
                            : status.urgency === "soon"
                            ? "text-[var(--tone-sky)]"
                            : "text-[var(--text-secondary)]"
                        }`}
                      >
                        · {status.label}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    {!task.completed ? (
                      <span className="flex items-center gap-1.5">
                        {isSnoozed ? (
                          <button
                            type="button"
                            onClick={() =>
                              snoozeTask(task.id, null).catch(() => {})
                            }
                            className="min-h-[32px] rounded-lg border border-[var(--border-default)] px-2.5 py-1 text-[11px] hover:border-[var(--tone-sky)]"
                          >
                            Unsnooze
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                snoozeTask(
                                  task.id,
                                  addCalendarDays(todayKey, 1)
                                ).catch(() => {})
                              }
                              className="min-h-[32px] rounded-lg border border-[var(--border-default)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            >
                              Snooze +1d
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                snoozeTask(
                                  task.id,
                                  addCalendarDays(todayKey, 3)
                                ).catch(() => {})
                              }
                              className="min-h-[32px] rounded-lg border border-[var(--border-default)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            >
                              +3d
                            </button>
                          </>
                        )}
                      </span>
                    ) : (
                      <span />
                    )}

                    <div className="flex shrink-0 items-center gap-1.5">
                      {!task.completed && (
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
                          aria-label={`Focus 25m on ${task.title}`}
                          className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--tone-sky)] hover:bg-sky-500/10 sm:border-0 sm:bg-transparent"
                        >
                          <Timer className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditTask(task)}
                        aria-label={`Edit ${task.title}`}
                        className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] sm:border-0 sm:bg-transparent"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTask(task.id).catch(() => {})}
                        aria-label={`Delete ${task.title}`}
                        className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:bg-rose-500/10 hover:text-[var(--tone-rose)] sm:border-0 sm:bg-transparent"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Google Calendar Events, Birthdays & Festivals Browser (-60d to +365d) */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[var(--tone-sky)]" />
              <h2 className="text-sm font-semibold">
                Google Calendar, Birthdays &amp; Festivals
              </h2>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              Synced window: 60 days past to 365 days ahead ({calendarEvents.length}{" "}
              total synced)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEventCreatorOpen(true)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1 text-xs font-medium text-[var(--tone-sky)] hover:bg-sky-500/20"
            >
              <Plus className="h-3.5 w-3.5" />
              Event / Birthday
            </button>
            {googleCalendarStatus.connected && (
              <button
                type="button"
                disabled={calendarSyncing}
                onClick={() => syncGoogleCalendar(false).catch(() => {})}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-emerald-500/40 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${calendarSyncing ? "animate-spin" : ""}`}
                />
                {calendarSyncing ? "Syncing..." : "Sync Calendar"}
              </button>
            )}
          </div>
        </div>

        {(googleCalendarStatus.connected || calendarEvents.length > 0) && (
          <div className="space-y-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
            {/* Horizon / Date Picker + Search */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "14d", label: "Next 14d" },
                    { id: "30d", label: "Next 30d" },
                    { id: "month", label: "Month" },
                    { id: "year", label: "Next 12m" },
                    { id: "past", label: "Past 60d" },
                    { id: "date", label: "Pick Date" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCalRange(opt.id)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      calRange === opt.id
                        ? "border-sky-500/50 bg-sky-500/15 text-[var(--tone-sky)]"
                        : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="relative min-w-0 sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  aria-label="Search synced calendar events"
                  value={calQuery}
                  onChange={(e) => setCalQuery(e.target.value)}
                  placeholder="Search festival, event..."
                  className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-sky-500"
                />
              </div>
            </div>

            {calRange === "month" && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="planner-cal-month"
                  className="text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Select month:
                </label>
                <input
                  id="planner-cal-month"
                  type="month"
                  value={calMonth}
                  onChange={(e) =>
                    setCalMonth(e.target.value || todayKey.slice(0, 7))
                  }
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono-num text-xs"
                />
              </div>
            )}

            {calRange === "date" && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="planner-cal-date"
                  className="text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Select date:
                </label>
                <input
                  id="planner-cal-date"
                  type="date"
                  value={calDate}
                  onChange={(e) => setCalDate(e.target.value || todayKey)}
                  className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono-num text-xs"
                />
              </div>
            )}

            {/* Type filter pills */}
            <div className="flex flex-wrap gap-1.5 border-t border-[var(--border-muted)] pt-2">
              {(
                [
                  { id: "all", label: `All (${calendarCounts.all})` },
                  { id: "events", label: `Events (${calendarCounts.events})` },
                  {
                    id: "gmail",
                    label: `Gmail / Tickets (${calendarCounts.gmail})`,
                  },
                  {
                    id: "birthdays",
                    label: `Birthdays (${calendarCounts.birthdays})`,
                  },
                  {
                    id: "holidays",
                    label: `Festivals / Holidays (${calendarCounts.holidays})`,
                  },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setCalType(pill.id)}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                    calType === pill.id
                      ? "bg-emerald-500/15 text-[var(--tone-green)] ring-1 ring-emerald-500/40"
                      : "bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {!googleCalendarStatus.connected && calendarEvents.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 py-4 text-center text-xs text-[var(--text-secondary)]">
            Connect Google Calendar in{" "}
            {onOpenSettings ? (
              <button
                type="button"
                onClick={onOpenSettings}
                className="font-semibold text-[var(--tone-sky)] underline hover:text-[var(--text-primary)]"
              >
                Settings -&gt; Google Calendar Live Sync
              </button>
            ) : (
              <span className="font-semibold text-[var(--text-primary)]">
                Settings -&gt; Google Calendar Live Sync
              </span>
            )}{" "}
            to automatically stream events, birthdays, and Indian festivals here
            in real time.
          </p>
        ) : filteredCalendarEvents.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 py-4 text-center text-xs text-[var(--text-secondary)]">
            No matching calendar events, birthdays, or festivals for this filter.
          </p>
        ) : (
          <div className="max-h-[420px] space-y-2 overflow-y-auto pr-0.5">
            {filteredCalendarEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-col gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  {ev.isBirthday ? (
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-[var(--tone-amber)]">
                      <Cake className="h-4 w-4" />
                    </span>
                  ) : ev.isFromGmail ? (
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-[var(--tone-amber)]">
                      <Mail className="h-4 w-4" />
                    </span>
                  ) : ev.isHoliday ? (
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-[var(--tone-green)]">
                      <Sparkles className="h-4 w-4" />
                    </span>
                  ) : (
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-[var(--tone-sky)]">
                      <Calendar className="h-4 w-4" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-semibold">{ev.title}</p>
                      {ev.isBirthday && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-[var(--tone-amber)]">
                          Birthday
                        </span>
                      )}
                      {ev.isFromGmail && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-[var(--tone-amber)]">
                          From Gmail / Ticket
                        </span>
                      )}
                      {ev.isHoliday && !ev.isBirthday && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-[var(--tone-green)]">
                          Festival / Holiday
                        </span>
                      )}
                      {typeof ev.reminderMinutes === "number" && (
                        <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-[var(--tone-amber)]">
                          {ev.reminderMinutes}m reminder
                        </span>
                      )}
                      <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                        {ev.calendarName}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono-num text-[11px] text-[var(--text-secondary)]">
                      {formatShortDate(ev.startDate)}
                      {ev.endDate > ev.startDate
                        ? ` – ${formatShortDate(ev.endDate)}`
                        : ""}{" "}
                      · {formatCalendarEventTimeRange(ev)}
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
                    Open
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <TaskEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        editingTask={editingTask}
        defaultIsReminder={defaultReminder}
      />

      <CalendarEventCreatorModal
        open={eventCreatorOpen}
        onClose={() => setEventCreatorOpen(false)}
        onOpenSettings={onOpenSettings}
      />
    </div>
  );
}
