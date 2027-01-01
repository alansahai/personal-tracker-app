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
import { generateTasksIcs } from "@/lib/ics";
import { triggerFileDownload } from "@/lib/download";
import {
  formatCalendarEventTimeRange,
  getUpcomingCalendarEvents,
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
  Plus,
  RefreshCw,
  Repeat,
  Timer,
  Trash2,
} from "lucide-react";

export function TaskPlannerView() {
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

  const todayKey = toLocalDateKey(new Date());
  const upcomingCalendarEvents = useMemo(
    () => getUpcomingCalendarEvents(calendarEvents, todayKey, 14),
    [calendarEvents, todayKey]
  );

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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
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
              className={`min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                tab === item.id
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] ring-1 ring-[var(--border-default)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="planner-scope-filter"
            className="text-xs text-[var(--text-secondary)]"
          >
            Scope
          </label>
          <select
            id="planner-scope-filter"
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            className="min-h-[36px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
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
                className="flex flex-col gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 transition hover:border-[var(--text-secondary)]/50 sm:flex-row sm:items-start sm:justify-between sm:p-5"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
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
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={`text-sm font-semibold ${
                          task.completed
                            ? "line-through text-[var(--text-secondary)]"
                            : ""
                        }`}
                      >
                        {task.title}
                      </h3>
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${PRIORITY_BADGE[task.priority]}`}
                      >
                        {task.priority}
                      </span>
                      <span className="rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                        {task.tag}
                      </span>
                      {projectName && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-[var(--tone-green)]">
                          <FolderGit2 className="h-2.5 w-2.5" />
                          {projectName}
                        </span>
                      )}
                      {task.isReminder && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-[var(--tone-amber)]">
                          <Bell className="h-2.5 w-2.5" />
                          {formatReminderLeadLabel(task.reminderMinutesBefore)}
                        </span>
                      )}
                      {task.recurrence && task.recurrence !== "none" && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] text-[var(--tone-sky)]">
                          <Repeat className="h-2.5 w-2.5" />
                          {task.recurrence}
                        </span>
                      )}
                      {isSnoozed && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-[10px] text-[var(--tone-amber)]">
                          <AlarmClock className="h-2.5 w-2.5" />
                          Snoozed → {task.snoozedUntil}
                        </span>
                      )}
                    </div>

                    {task.description && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {task.description}
                      </p>
                    )}

                    {/* Subtasks checklist */}
                    {taskSubtasks.length > 0 && (
                      <div className="mt-2.5 space-y-1.5 border-l-2 border-[var(--border-default)] pl-3">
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

                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5">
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
                      </span>

                      {!task.completed && (
                        <span className="flex items-center gap-1">
                          {isSnoozed ? (
                            <button
                              type="button"
                              onClick={() =>
                                snoozeTask(task.id, null).catch(() => {})
                              }
                              className="min-h-[28px] rounded-md border border-[var(--border-default)] px-2 py-0.5 text-[11px] hover:border-[var(--tone-sky)]"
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
                                className="min-h-[28px] rounded-md border border-[var(--border-default)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
                                className="min-h-[28px] rounded-md border border-[var(--border-default)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                +3d
                              </button>
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-end gap-1.5 border-t border-[var(--border-muted)] pt-2.5 sm:border-0 sm:pt-0">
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
                      className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--tone-sky)] hover:bg-sky-500/10 sm:border-0 sm:bg-transparent"
                    >
                      <Timer className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditTask(task)}
                    aria-label={`Edit ${task.title}`}
                    className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] sm:border-0 sm:bg-transparent"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteTask(task.id).catch(() => {})}
                    aria-label={`Delete ${task.title}`}
                    className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:bg-rose-500/10 hover:text-[var(--tone-rose)] sm:border-0 sm:bg-transparent"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upcoming Google Calendar Events & Birthdays */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[var(--tone-sky)]" />
            <h2 className="text-sm font-semibold">
              Google Calendar &amp; Birthdays (Next 14 Days)
            </h2>
          </div>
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

        {!googleCalendarStatus.connected && upcomingCalendarEvents.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 py-4 text-center text-xs text-[var(--text-secondary)]">
            Connect Google Calendar in{" "}
            <span className="font-semibold text-[var(--text-primary)]">
              Settings -&gt; Google Calendar Live Sync
            </span>{" "}
            to automatically stream events and birthdays here in real time.
          </p>
        ) : upcomingCalendarEvents.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 py-4 text-center text-xs text-[var(--text-secondary)]">
            No upcoming Google Calendar events or birthdays in the next 14 days.
          </p>
        ) : (
          <div className="space-y-2">
            {upcomingCalendarEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-col gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  {ev.isBirthday ? (
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-[var(--tone-amber)]">
                      <Cake className="h-4 w-4" />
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
    </div>
  );
}
