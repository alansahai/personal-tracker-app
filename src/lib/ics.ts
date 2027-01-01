import { PlannerTask, TaskPriority, TaskRecurrence } from "@/types/tracker";
import { addCalendarDays, isValidDateKey } from "./dates";

function escapeIcsText(text: string): string {
  return (text || "")
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function foldIcsLine(line: string): string {
  if (line.length <= 75) return line;
  const parts: string[] = [];
  let cursor = 0;
  while (cursor < line.length) {
    const chunkLen = cursor === 0 ? 75 : 74;
    parts.push((cursor === 0 ? "" : " ") + line.slice(cursor, cursor + chunkLen));
    cursor += chunkLen;
  }
  return parts.join("\r\n");
}

function formatUtcTimestamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function priorityToIcsNumber(p: TaskPriority): number {
  if (p === "high") return 1;
  if (p === "medium") return 5;
  return 9;
}

function recurrenceToRrule(r?: TaskRecurrence): string | null {
  switch (r) {
    case "daily":
      return "FREQ=DAILY";
    case "weekdays":
      return "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR";
    case "weekly":
      return "FREQ=WEEKLY";
    case "monthly":
      return "FREQ=MONTHLY";
    default:
      return null;
  }
}

function computeTimedEnd(dateKey: string, hour: number, minute: number): string {
  const totalMin = hour * 60 + minute + 30;
  const nextDayOffset = Math.floor(totalMin / 1440);
  const remMin = totalMin % 1440;
  const endDateKey =
    nextDayOffset > 0 ? addCalendarDays(dateKey, nextDayOffset) : dateKey;
  const eh = String(Math.floor(remMin / 60)).padStart(2, "0");
  const em = String(remMin % 60).padStart(2, "0");
  return `${endDateKey.replace(/-/g, "")}T${eh}${em}00`;
}

function formatValarmTrigger(minutesBefore: number): string {
  const safe = Math.max(0, Math.min(10080, Math.trunc(minutesBefore)));
  if (safe === 0) return "PT0S";
  if (safe % 1440 === 0) return `-P${safe / 1440}D`;
  if (safe % 60 === 0) return `-PT${safe / 60}H`;
  return `-PT${safe}M`;
}

/**
 * Generates an RFC 5545 compliant iCalendar (.ics) string for planner tasks
 * and reminders (emitting VALARM blocks when reminders/alarm lead times are set).
 */
export function generateTasksIcs(
  tasks: PlannerTask[],
  options: {
    includeCompleted?: boolean;
    calendarName?: string;
    projectNamesById?: Record<string, string>;
    now?: Date;
  } = {}
): string {
  const includeCompleted = options.includeCompleted ?? false;
  const calendarName = options.calendarName || "Alan S · Deadlines";
  const projectNamesById = options.projectNamesById || {};
  const dtStamp = formatUtcTimestamp(options.now || new Date());

  const selected = tasks.filter((t) => includeCompleted || !t.completed);

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Alan Personal Tracker//Deadlines Export//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const task of selected) {
    const [rawDate, rawTime] = (task.deadline || "").split("T");
    if (!isValidDateKey(rawDate)) continue;

    const projectName = task.projectId
      ? projectNamesById[task.projectId]
      : undefined;

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${escapeIcsText(task.id)}@alan-personal-tracker`);
    lines.push(`DTSTAMP:${dtStamp}`);

    if (rawTime && /^\d{2}:\d{2}$/.test(rawTime)) {
      const [hhStr, mmStr] = rawTime.split(":");
      const hh = Number(hhStr);
      const mm = Number(mmStr);
      lines.push(`DTSTART:${rawDate.replace(/-/g, "")}T${hhStr}${mmStr}00`);
      lines.push(`DTEND:${computeTimedEnd(rawDate, hh, mm)}`);
    } else {
      const nextDay = addCalendarDays(rawDate, 1);
      lines.push(`DTSTART;VALUE=DATE:${rawDate.replace(/-/g, "")}`);
      lines.push(`DTEND;VALUE=DATE:${nextDay.replace(/-/g, "")}`);
    }

    const summaryPrefix = task.isReminder ? "Reminder: " : "";
    lines.push(`SUMMARY:${escapeIcsText(summaryPrefix + task.title)}`);

    const descParts: string[] = [];
    if (task.description.trim()) {
      descParts.push(task.description.trim());
    }
    const metaSegments = [
      `Priority: ${task.priority.toUpperCase()}`,
      `Tag: ${task.tag}`,
    ];
    if (projectName) {
      metaSegments.push(`Project: ${projectName}`);
    }
    descParts.push(metaSegments.join(" | "));
    if (task.subtasks && task.subtasks.length > 0) {
      descParts.push(
        "Subtasks:\n" +
          task.subtasks
            .map((st) => `- [${st.done ? "x" : " "}] ${st.title}`)
            .join("\n")
      );
    }
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join("\n\n"))}`);
    const categories = [task.tag, projectName]
      .filter((x): x is string => Boolean(x))
      .map(escapeIcsText)
      .join(",");
    lines.push(`CATEGORIES:${categories}`);
    lines.push(`PRIORITY:${priorityToIcsNumber(task.priority)}`);
    lines.push(`STATUS:${task.completed ? "COMPLETED" : "CONFIRMED"}`);

    const rrule = recurrenceToRrule(task.recurrence);
    if (rrule) {
      lines.push(`RRULE:${rrule}`);
    }

    const hasAlarm =
      Boolean(task.isReminder) ||
      (typeof task.reminderMinutesBefore === "number" &&
        task.reminderMinutesBefore >= 0);
    if (hasAlarm && !task.completed) {
      const leadMins = task.reminderMinutesBefore ?? 30;
      lines.push("BEGIN:VALARM");
      lines.push("ACTION:DISPLAY");
      lines.push(`DESCRIPTION:${escapeIcsText(`Reminder: ${task.title}`)}`);
      lines.push(`TRIGGER:${formatValarmTrigger(leadMins)}`);
      lines.push("END:VALARM");
    }

    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}
