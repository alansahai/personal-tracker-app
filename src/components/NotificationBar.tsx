"use client";

import React, { useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import {
  addCalendarDays,
  getDeadlineStatus,
  isTaskAlertDue,
  toLocalDateKey,
} from "@/lib/dates";
import {
  formatCalendarEventTimeRange,
  getCalendarEventsForDate,
} from "@/lib/calendar-events";
import {
  AlarmClock,
  AlertTriangle,
  Bell,
  Cake,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Mail,
  Sparkles,
} from "lucide-react";

export function NotificationBar({
  onGoToTasks,
}: {
  onGoToTasks?: () => void;
}) {
  const { tasks, projects, calendarEvents, toggleTaskComplete, snoozeTask } =
    useTracker();
  const [expanded, setExpanded] = useState(false);
  const todayKey = toLocalDateKey(new Date());

  const projectNames = new Map(projects.map((p) => [p.id, p.name]));

  const urgentTasks = tasks
    .filter((t) => isTaskAlertDue(t, todayKey))
    .map((t) => ({ task: t, status: getDeadlineStatus(t.deadline, todayKey) }))
    .sort((a, b) => a.status.daysDiff - b.status.daysDiff);

  const todayCalendarEvents = getCalendarEventsForDate(calendarEvents, todayKey);
  const todayBirthdays = todayCalendarEvents.filter((e) => e.isBirthday);
  const todayHolidays = todayCalendarEvents.filter(
    (e) => !e.isBirthday && Boolean(e.isHoliday)
  );
  const todayOtherEvents = todayCalendarEvents.filter(
    (e) => !e.isBirthday && !e.isHoliday
  );

  if (urgentTasks.length === 0 && todayCalendarEvents.length === 0) return null;

  const overdueCount = urgentTasks.filter(
    (u) => u.status.urgency === "overdue"
  ).length;
  const todayCount = urgentTasks.filter(
    (u) => u.status.urgency === "today"
  ).length;
  const soonCount = urgentTasks.filter(
    (u) =>
      u.status.urgency === "soon" || u.status.urgency === "upcoming"
  ).length;

  const hasOverdue = overdueCount > 0;
  const hasUrgentTasks = urgentTasks.length > 0;

  return (
    <div
      className={`border-b ${
        hasOverdue
          ? "border-rose-500/30 bg-rose-500/10"
          : hasUrgentTasks
          ? "border-amber-500/30 bg-amber-500/10"
          : "border-sky-500/30 bg-sky-500/10"
      }`}
    >
      <div className="mx-auto max-w-6xl px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm">
            {hasOverdue ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--tone-rose)]" />
            ) : !hasUrgentTasks && todayBirthdays.length > 0 ? (
              <Cake className="h-4 w-4 shrink-0 text-[var(--tone-amber)]" />
            ) : !hasUrgentTasks && todayHolidays.length > 0 ? (
              <Sparkles className="h-4 w-4 shrink-0 text-[var(--tone-green)]" />
            ) : !hasUrgentTasks ? (
              <Calendar className="h-4 w-4 shrink-0 text-[var(--tone-sky)]" />
            ) : (
              <Bell className="h-4 w-4 shrink-0 text-[var(--tone-amber)]" />
            )}
            <span className="font-medium">
              {overdueCount > 0 && (
                <span className="text-[var(--tone-rose)]">
                  {overdueCount} overdue
                  {todayCount + soonCount + todayCalendarEvents.length > 0
                    ? " · "
                    : ""}
                </span>
              )}
              {todayCount > 0 && (
                <span className="text-[var(--tone-amber)]">
                  {todayCount} due today
                  {soonCount + todayCalendarEvents.length > 0 ? " · " : ""}
                </span>
              )}
              {soonCount > 0 && (
                <span className="text-[var(--text-primary)]">
                  {soonCount} due within 48h
                  {todayCalendarEvents.length > 0 ? " · " : ""}
                </span>
              )}
              {todayBirthdays.length > 0 && (
                <span className="text-[var(--tone-amber)]">
                  {todayBirthdays.length} birthday
                  {todayBirthdays.length > 1 ? "s" : ""} today
                  {todayHolidays.length + todayOtherEvents.length > 0 ? " · " : ""}
                </span>
              )}
              {todayHolidays.length > 0 && (
                <span className="text-[var(--tone-green)]">
                  {todayHolidays.length} festival
                  {todayHolidays.length > 1 ? "s" : ""} today
                  {todayOtherEvents.length > 0 ? " · " : ""}
                </span>
              )}
              {todayOtherEvents.length > 0 && (
                <span className="text-[var(--tone-sky)]">
                  {todayOtherEvents.length} calendar event
                  {todayOtherEvents.length > 1 ? "s" : ""} today
                </span>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onGoToTasks && (
              <button
                type="button"
                onClick={onGoToTasks}
                className="inline-flex min-h-[30px] items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium transition hover:border-emerald-500/40"
              >
                Open Planner
              </button>
            )}
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-transparent px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              {expanded ? "Hide" : "Details"}
              {expanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {expanded && (
          <ul className="mt-2.5 space-y-1.5 border-t border-[var(--border-default)]/60 pt-2.5">
            {todayCalendarEvents.map((ev) => (
              <li
                key={ev.id}
                className="flex flex-col gap-2 rounded-lg bg-[var(--bg-surface)]/90 px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start gap-2">
                    {ev.isBirthday ? (
                      <Cake className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--tone-amber)]" />
                    ) : ev.isFromGmail ? (
                      <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--tone-amber)]" />
                    ) : ev.isHoliday ? (
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--tone-green)]" />
                    ) : (
                      <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--tone-sky)]" />
                    )}
                    <span className="break-words font-medium leading-snug text-[var(--text-primary)]">
                      {ev.title}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pl-5">
                    {ev.isFromGmail && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-[var(--tone-amber)]">
                        From Gmail / Ticket
                      </span>
                    )}
                    <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                      {formatCalendarEventTimeRange(ev)}
                    </span>
                    {typeof ev.reminderMinutes === "number" && (
                      <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-[var(--tone-amber)]">
                        {ev.reminderMinutes}m reminder
                      </span>
                    )}
                  </div>
                </div>
                {ev.htmlLink && (
                  <a
                    href={ev.htmlLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center justify-end gap-1 pl-5 text-[11px] font-medium text-[var(--tone-sky)] hover:underline sm:pl-0"
                  >
                    Open
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </li>
            ))}
            {urgentTasks.map(({ task, status }) => (
              <li
                key={task.id}
                className="flex flex-col gap-2.5 rounded-lg bg-[var(--bg-surface)]/90 px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start gap-2">
                    <Clock
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        status.urgency === "overdue"
                          ? "text-[var(--tone-rose)]"
                          : status.urgency === "today"
                          ? "text-[var(--tone-amber)]"
                          : "text-[var(--tone-sky)]"
                      }`}
                    />
                    <span className="break-words font-medium leading-snug text-[var(--text-primary)]">
                      {task.title}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pl-5">
                    {task.isReminder && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-[var(--tone-amber)]">
                        Reminder
                      </span>
                    )}
                    {task.projectId && projectNames.get(task.projectId) && (
                      <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-[var(--tone-green)]">
                        {projectNames.get(task.projectId)}
                      </span>
                    )}
                    <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                      {status.label}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:flex sm:shrink-0 sm:items-center sm:justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      snoozeTask(task.id, addCalendarDays(todayKey, 1)).catch(
                        () => {}
                      )
                    }
                    className="flex min-h-[32px] items-center justify-center gap-1 rounded-md border border-[var(--border-default)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <AlarmClock className="h-3 w-3" />
                    +1d
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      toggleTaskComplete(task.id, true).catch(() => {})
                    }
                    className="flex min-h-[32px] items-center justify-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-[var(--tone-green)] hover:bg-emerald-500/20"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    Done
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
