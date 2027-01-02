import {
  CURRENT_SCHEMA_VERSION,
  CalendarEvent,
  GoogleCalendarStatus,
} from "@/types/tracker";
import {
  addCalendarDays,
  isValidDateKey,
  toDateKeyInTimeZone,
} from "./dates";

export const GOOGLE_CONTACTS_BIRTHDAYS_CALENDAR_ID =
  "#contacts@group.v.calendar.google.com";
export const GOOGLE_INDIA_HOLIDAYS_CALENDAR_ID =
  "en.indian#holiday@group.v.calendar.google.com";
export const DEFAULT_CALENDAR_TIMEZONE = "Asia/Kolkata";

export interface RawGoogleCalendarEvent {
  id?: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  eventType?: string;
  updated?: string;
  organizer?: {
    email?: string;
    displayName?: string;
    self?: boolean;
  };
  reminders?: {
    useDefault?: boolean;
    overrides?: Array<{ method?: string; minutes?: number }>;
  };
  extendedProperties?: {
    private?: Record<string, string>;
    shared?: Record<string, string>;
  };
  start?: {
    date?: string;
    dateTime?: string;
    timeZone?: string;
  };
  end?: {
    date?: string;
    dateTime?: string;
    timeZone?: string;
  };
}

export function createDefaultGoogleCalendarStatus(
  nowIso: string = new Date().toISOString()
): GoogleCalendarStatus {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    connected: false,
    canWrite: false,
    email: null,
    lastSyncedAt: null,
    lastSyncError: null,
    watchExpiresAt: null,
    calendarCount: 0,
    webhookActive: false,
    updatedAt: nowIso,
  };
}

function dualHashHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 5381;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 = ((h2 << 5) + h2) ^ code;
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, "0") +
    (h2 >>> 0).toString(16).padStart(8, "0")
  );
}

export function buildCalendarEventDocId(
  calendarId: string,
  googleEventId: string
): string {
  const safePrefix = googleEventId
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24);
  const hash = dualHashHex(`${calendarId}::${googleEventId}`);
  return `gcal_${safePrefix ? `${safePrefix}_` : ""}${hash}`;
}

function sanitizeSafeHttpUrl(raw?: string): string | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString().slice(0, 500);
    }
    return null;
  } catch {
    return null;
  }
}

function safeDateKeyInTz(ms: number, timeZone: string): string {
  try {
    return toDateKeyInTimeZone(new Date(ms), timeZone);
  } catch {
    return toDateKeyInTimeZone(new Date(ms), DEFAULT_CALENDAR_TIMEZONE);
  }
}

export function isBirthdayGoogleCalendar(
  calendarId: string,
  calendarSummary = "",
  ev?: RawGoogleCalendarEvent
): boolean {
  const idLower = calendarId.toLowerCase();
  const sumLower = calendarSummary.toLowerCase();
  return (
    idLower.includes("#contacts@group.v.calendar.google.com") ||
    idLower.includes("addressbook#contacts@") ||
    ev?.eventType === "birthday" ||
    ev?.extendedProperties?.private?.trackerKind === "birthday" ||
    sumLower.includes("birthday")
  );
}

export function isGmailGoogleEvent(ev?: RawGoogleCalendarEvent): boolean {
  if (!ev) return false;
  if (ev.eventType === "fromGmail") return true;
  if (ev.extendedProperties?.private?.trackerKind === "gmail") return true;
  return false;
}

export function extractReminderMinutes(ev?: RawGoogleCalendarEvent): number | null {
  const overrides = ev?.reminders?.overrides;
  if (!Array.isArray(overrides) || overrides.length === 0) return null;
  const isValidOverride = (o: { method?: string; minutes?: number }) =>
    typeof o?.minutes === "number" &&
    Number.isInteger(o.minutes) &&
    o.minutes >= 0 &&
    o.minutes <= 40320;
  // Prefer popup notification lead time over email-only reminders when both exist.
  const popup = overrides.find(
    (o) => o?.method === "popup" && isValidOverride(o)
  );
  if (popup) return popup.minutes as number;
  const fallback = overrides.find(isValidOverride);
  return fallback ? (fallback.minutes as number) : null;
}

export function isHolidayGoogleCalendar(
  calendarId: string,
  calendarSummary = ""
): boolean {
  const idLower = calendarId.toLowerCase();
  const sumLower = calendarSummary.toLowerCase();
  return (
    idLower.includes("#holiday@group.v.calendar.google.com") ||
    idLower.includes("#holiday@group") ||
    sumLower.includes("holiday") ||
    sumLower.includes("festival")
  );
}

/**
 * Converts a raw Google Calendar API v3 event instance (`singleEvents=true`) into
 * the app's normalized `CalendarEvent` schema with inclusive `YYYY-MM-DD` date bounds.
 */
export function normalizeGoogleCalendarEvent(
  raw: RawGoogleCalendarEvent,
  calendarId: string,
  calendarName: string,
  fallbackTimeZone: string = DEFAULT_CALENDAR_TIMEZONE,
  nowIso: string = new Date().toISOString()
): CalendarEvent | null {
  if (!raw || !raw.id || raw.status === "cancelled") {
    return null;
  }

  const isBirthday = isBirthdayGoogleCalendar(calendarId, calendarName, raw);
  const isFromGmail = isGmailGoogleEvent(raw);
  const isHoliday =
    !isBirthday && isHolidayGoogleCalendar(calendarId, calendarName);
  const titleRaw = (raw.summary || "").trim();
  const title = (
    titleRaw || (isBirthday ? "Birthday" : "(Untitled Event)")
  ).slice(0, 200);

  const tz =
    raw.start?.timeZone || fallbackTimeZone || DEFAULT_CALENDAR_TIMEZONE;

  let allDay = false;
  let startDate = "";
  let endDate = "";
  let startDateTime: string | null = null;
  let endDateTime: string | null = null;

  if (raw.start?.date && isValidDateKey(raw.start.date)) {
    allDay = true;
    startDate = raw.start.date;
    const rawEndExclusive =
      raw.end?.date && isValidDateKey(raw.end.date)
        ? raw.end.date
        : addCalendarDays(startDate, 1);
    const inclusiveEnd = addCalendarDays(rawEndExclusive, -1);
    endDate = inclusiveEnd < startDate ? startDate : inclusiveEnd;
  } else if (raw.start?.dateTime) {
    const startMs = Date.parse(raw.start.dateTime);
    if (!Number.isFinite(startMs)) return null;
    const parsedEndMs = raw.end?.dateTime ? Date.parse(raw.end.dateTime) : NaN;
    const endMs =
      Number.isFinite(parsedEndMs) && parsedEndMs >= startMs
        ? parsedEndMs
        : startMs;
    startDate = safeDateKeyInTz(startMs, tz);
    // Subtract 1ms when end > start so midnight-ending events (e.g. 22:00-00:00) stay on one day
    const inclusiveEndMs = endMs > startMs ? endMs - 1 : endMs;
    endDate = safeDateKeyInTz(inclusiveEndMs, tz);
    if (endDate < startDate) endDate = startDate;
    startDateTime = new Date(startMs).toISOString();
    endDateTime = new Date(endMs).toISOString();
  } else {
    return null;
  }

  return {
    id: buildCalendarEventDocId(calendarId, raw.id),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    googleEventId: raw.id.slice(0, 200),
    calendarId: calendarId.slice(0, 200),
    calendarName: (calendarName || "Google Calendar").trim().slice(0, 120),
    title,
    description: (raw.description || "").trim().slice(0, 2000),
    location: (raw.location || "").trim().slice(0, 300),
    allDay,
    startDate,
    endDate,
    startDateTime,
    endDateTime,
    isBirthday,
    isHoliday,
    isFromGmail,
    eventType: (raw.eventType || (isBirthday ? "birthday" : "default")).slice(
      0,
      40
    ),
    reminderMinutes: extractReminderMinutes(raw),
    status: raw.status === "tentative" ? "tentative" : "confirmed",
    htmlLink: sanitizeSafeHttpUrl(raw.htmlLink),
    updatedAt:
      raw.updated && !Number.isNaN(Date.parse(raw.updated))
        ? new Date(raw.updated).toISOString()
        : nowIso,
  };
}

export function sortCalendarEvents(events: CalendarEvent[]): CalendarEvent[] {
  return [...events].sort((a, b) => {
    if (a.startDate !== b.startDate) {
      return a.startDate.localeCompare(b.startDate);
    }
    if (a.isBirthday !== b.isBirthday) {
      return a.isBirthday ? -1 : 1;
    }
    if (Boolean(a.isHoliday) !== Boolean(b.isHoliday)) {
      return a.isHoliday ? -1 : 1;
    }
    if (a.allDay !== b.allDay) {
      return a.allDay ? -1 : 1;
    }
    if (a.startDateTime && b.startDateTime) {
      return a.startDateTime.localeCompare(b.startDateTime);
    }
    return a.title.localeCompare(b.title);
  });
}

export function getCalendarEventsForDate(
  events: CalendarEvent[],
  dateKey: string
): CalendarEvent[] {
  return events
    .filter((e) => e.startDate <= dateKey && e.endDate >= dateKey)
    .sort((a, b) => {
      if (a.isBirthday !== b.isBirthday) {
        return a.isBirthday ? -1 : 1;
      }
      if (Boolean(a.isHoliday) !== Boolean(b.isHoliday)) {
        return a.isHoliday ? -1 : 1;
      }
      if (a.allDay !== b.allDay) {
        return a.allDay ? -1 : 1;
      }
      if (a.startDateTime && b.startDateTime) {
        return a.startDateTime.localeCompare(b.startDateTime);
      }
      if (a.startDate !== b.startDate) {
        return a.startDate.localeCompare(b.startDate);
      }
      return a.title.localeCompare(b.title);
    });
}

export function getUpcomingCalendarEvents(
  events: CalendarEvent[],
  fromDateKey: string,
  daysAhead = 14
): CalendarEvent[] {
  const maxDateKey = addCalendarDays(fromDateKey, Math.max(0, daysAhead));
  return sortCalendarEvents(
    events.filter((e) => e.endDate >= fromDateKey && e.startDate <= maxDateKey)
  );
}

export function getCalendarEventsInMonth(
  events: CalendarEvent[],
  monthKey: string // YYYY-MM
): CalendarEvent[] {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return [];
  const monthStart = `${monthKey}-01`;
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const monthEnd = `${monthKey}-${String(lastDay).padStart(2, "0")}`;
  return sortCalendarEvents(
    events.filter((e) => e.endDate >= monthStart && e.startDate <= monthEnd)
  );
}

export function formatCalendarEventTimeRange(
  ev: Pick<
    CalendarEvent,
    "allDay" | "startDateTime" | "endDateTime" | "isBirthday" | "isHoliday"
  >
): string {
  if (ev.isBirthday) return "Birthday · All day";
  if (ev.isHoliday && ev.allDay) return "Festival / Holiday · All day";
  if (ev.allDay || !ev.startDateTime) return "All day";

  const fmt = new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const startLabel = fmt.format(new Date(ev.startDateTime));
  if (!ev.endDateTime || ev.endDateTime === ev.startDateTime) {
    return startLabel;
  }
  const endLabel = fmt.format(new Date(ev.endDateTime));
  return startLabel === endLabel ? startLabel : `${startLabel} – ${endLabel}`;
}
