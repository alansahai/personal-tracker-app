/**
 * Date utilities using local wall-clock YYYY-MM-DD strings
 * to prevent UTC timezone drift when logging daily habits.
 */

export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseLocalDateKey(key: string): Date {
  const safe = (key || "").split("T")[0];
  const parts = safe.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return new Date();
  }
  const [y, m, d] = parts;
  return new Date(y, (m || 1) - 1, d || 1);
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

export function getDeadlineStatus(deadline: string): {
  label: string;
  urgency: "overdue" | "today" | "soon" | "upcoming";
  daysDiff: number;
} {
  const datePart = deadline.split("T")[0];
  const todayKey = toLocalDateKey(new Date());
  const target = parseLocalDateKey(datePart);
  const today = parseLocalDateKey(todayKey);
  const diffMs = target.getTime() - today.getTime();
  const daysDiff = Math.round(diffMs / (1000 * 60 * 60 * 24));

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
