/**
 * Date utilities using local wall-clock YYYY-MM-DD strings
 * and UTC calendar-day arithmetic to avoid timezone/DST drift.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

export function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [y, m, d] = key.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return (
    utc.getUTCFullYear() === y &&
    utc.getUTCMonth() === m - 1 &&
    utc.getUTCDate() === d
  );
}

export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Formats a Date into YYYY-MM-DD in an explicit IANA timezone (e.g. "Asia/Kolkata").
 */
export function toDateKeyInTimeZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const lookup: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      lookup[part.type] = part.value;
    }
  }
  return `${lookup.year}-${lookup.month}-${lookup.day}`;
}

export function parseLocalDateKey(key: string): Date {
  const safe = (key || "").split("T")[0];
  if (!isValidDateKey(safe)) {
    return new Date();
  }
  const [y, m, d] = safe.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function toUtcDayNumber(key: string): number {
  const safe = (key || "").split("T")[0];
  const [y, m, d] = safe.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

/**
 * Exact signed difference in calendar days (`toKey - fromKey`), immune to DST.
 */
export function diffCalendarDays(fromKey: string, toKey: string): number {
  return toUtcDayNumber(toKey) - toUtcDayNumber(fromKey);
}

export function addCalendarDays(key: string, deltaDays: number): string {
  const safe = (key || "").split("T")[0];
  const [y, m, d] = safe.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(utc.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function getDayOfWeek(key: string): number {
  const safe = (key || "").split("T")[0];
  const [y, m, d] = safe.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Returns the Monday..Sunday [startKey, endKey] bounds containing `key`.
 */
export function getIsoWeekBounds(key: string): {
  startKey: string;
  endKey: string;
} {
  const dow = getDayOfWeek(key); // 0=Sun..6=Sat
  const offsetFromMon = dow === 0 ? -6 : 1 - dow;
  const startKey = addCalendarDays(key, offsetFromMon);
  const endKey = addCalendarDays(startKey, 6);
  return { startKey, endKey };
}

/**
 * Computes the next local YYYY-MM-DD (preserving optional THH:mm) for a recurring task.
 */
export function getNextRecurringDeadline(
  deadline: string,
  recurrence: "daily" | "weekdays" | "weekly" | "monthly"
): string {
  const [datePart, timePart] = (deadline || "").split("T");
  const base = isValidDateKey(datePart) ? datePart : toLocalDateKey(new Date());
  let nextDate = base;

  if (recurrence === "daily") {
    nextDate = addCalendarDays(base, 1);
  } else if (recurrence === "weekdays") {
    let cursor = addCalendarDays(base, 1);
    while (getDayOfWeek(cursor) === 0 || getDayOfWeek(cursor) === 6) {
      cursor = addCalendarDays(cursor, 1);
    }
    nextDate = cursor;
  } else if (recurrence === "weekly") {
    nextDate = addCalendarDays(base, 7);
  } else if (recurrence === "monthly") {
    const [y, m, d] = base.split("-").map(Number);
    const nextMonth = m === 12 ? 1 : m + 1;
    const nextYear = m === 12 ? y + 1 : y;
    const maxDay = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
    const clampedDay = Math.min(d, maxDay);
    nextDate = `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(
      clampedDay
    ).padStart(2, "0")}`;
  }

  return timePart ? `${nextDate}T${timePart}` : nextDate;
}

/**
 * Derives sorted unique years from the current date, profile settings, and user data.
 * Never relies on hardcoded years.
 */
export function deriveAvailableYears(params: {
  currentYear: number;
  targetYear?: number;
  dateKeys?: string[];
  summaryYears?: number[];
  configuredYears?: number[];
}): number[] {
  const years = new Set<number>();
  years.add(params.currentYear);
  if (
    typeof params.targetYear === "number" &&
    params.targetYear >= 2020 &&
    params.targetYear <= 2100
  ) {
    years.add(params.targetYear);
  }
  for (const y of params.summaryYears || []) {
    if (Number.isInteger(y) && y >= 2020 && y <= 2100) years.add(y);
  }
  for (const y of params.configuredYears || []) {
    if (Number.isInteger(y) && y >= 2020 && y <= 2100) years.add(y);
  }
  for (const key of params.dateKeys || []) {
    const match = /^(\d{4})-/.exec(key || "");
    if (match) {
      const y = Number(match[1]);
      if (y >= 2020 && y <= 2100) years.add(y);
    }
  }
  return Array.from(years).sort((a, b) => a - b);
}

export function formatDisplayDate(key: string): string {
  const date = parseLocalDateKey(key);
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatShortDate(key: string): string {
  const date = parseLocalDateKey(key);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

/**
 * Generates an array of week columns (Sunday -> Saturday) covering the full year.
 */
export function getYearCalendarWeeks(year: number): (string | null)[][] {
  const start = new Date(year, 0, 1);
  const end = new Date(year, 11, 31);
  const weeks: (string | null)[][] = [];
  let currentWeek: (string | null)[] = new Array(start.getDay()).fill(null);

  const cursor = new Date(start);
  while (cursor <= end) {
    currentWeek.push(toLocalDateKey(cursor));
    if (currentWeek.length === 7) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  if (currentWeek.length > 0) {
    while (currentWeek.length < 7) {
      currentWeek.push(null);
    }
    weeks.push(currentWeek);
  }

  return weeks;
}

export function getDeadlineStatus(
  deadline: string,
  todayKey: string = toLocalDateKey(new Date())
): {
  label: string;
  urgency: "overdue" | "today" | "soon" | "upcoming";
  daysDiff: number;
} {
  const datePart = (deadline || "").split("T")[0];
  if (!isValidDateKey(datePart)) {
    return { label: "Upcoming", urgency: "upcoming", daysDiff: 0 };
  }

  const daysDiff = diffCalendarDays(todayKey, datePart);

  if (daysDiff < 0) {
    const abs = Math.abs(daysDiff);
    return {
      label: `Overdue by ${abs}d`,
      urgency: "overdue",
      daysDiff,
    };
  }
  if (daysDiff === 0) {
    return { label: "Due today", urgency: "today", daysDiff: 0 };
  }
  if (daysDiff <= 2) {
    return {
      label: daysDiff === 1 ? "Due tomorrow" : `Due in ${daysDiff}d`,
      urgency: "soon",
      daysDiff,
    };
  }
  return {
    label: `Due in ${daysDiff}d`,
    urgency: "upcoming",
    daysDiff,
  };
}

/**
 * Determines whether an incomplete, unsnoozed task/reminder should appear in
 * the in-app reminder bar / Today urgent deadlines list.
 */
export function isTaskAlertDue(
  task: {
    completed: boolean;
    deadline: string;
    snoozedUntil?: string | null;
    isReminder?: boolean;
    reminderMinutesBefore?: number | null;
  },
  todayKey: string = toLocalDateKey(new Date())
): boolean {
  if (task.completed) return false;
  if (task.snoozedUntil && task.snoozedUntil > todayKey) return false;

  const status = getDeadlineStatus(task.deadline, todayKey);
  if (
    status.urgency === "overdue" ||
    status.urgency === "today" ||
    status.urgency === "soon"
  ) {
    return true;
  }

  if (task.isReminder) {
    const leadDays =
      typeof task.reminderMinutesBefore === "number" &&
      task.reminderMinutesBefore > 0
        ? Math.max(2, Math.ceil(task.reminderMinutesBefore / 1440))
        : 2;
    return status.daysDiff <= leadDays;
  }

  return false;
}
