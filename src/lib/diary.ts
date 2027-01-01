import { DayNote, Habit, PlannerTask, Project } from "@/types/tracker";
import { HabitLogsByDate, deriveHabitLogStatus } from "./scoring";

export const DIARY_PROMPTS = [
  "What moved the needle most today?",
  "What challenge showed up today, and how did you respond?",
  "One small win or moment worth remembering a year from now.",
  "What drained energy vs. what gave you energy today?",
  "What is one clear priority to carry into tomorrow morning?",
  "What are you grateful for right now?",
] as const;

export function getMonthCalendarCells(monthKey: string): (string | null)[] {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return [];
  const y = Number(match[1]);
  const m = Number(match[2]);
  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();

  const cells: (string | null)[] = new Array(firstDow).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(
      `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
    );
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export function isNonEmptyDiaryEntry(entry: DayNote | undefined): boolean {
  if (!entry) return false;
  return Boolean(
    entry.note.trim() ||
      entry.title?.trim() ||
      entry.mood !== null ||
      (entry.tags && entry.tags.length > 0)
  );
}

/**
 * Finds entries from prior/other years sharing the exact MM-DD month & day.
 */
export function getOnThisDayEntries(
  dayNotes: Record<string, DayNote>,
  targetDateKey: string
): DayNote[] {
  const monthDay = targetDateKey.slice(5);
  if (!/^\d{2}-\d{2}$/.test(monthDay)) return [];
  return Object.values(dayNotes)
    .filter(
      (entry) =>
        entry.date !== targetDateKey &&
        entry.date.slice(5) === monthDay &&
        isNonEmptyDiaryEntry(entry)
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function collectDiaryTags(
  dayNotes: Record<string, DayNote>
): Array<{ tag: string; count: number }> {
  const counts = new Map<string, number>();
  for (const entry of Object.values(dayNotes)) {
    for (const rawTag of entry.tags || []) {
      const clean = rawTag.trim().toLowerCase();
      if (!clean) continue;
      counts.set(clean, (counts.get(clean) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export function filterDiaryEntries(
  dayNotes: Record<string, DayNote>,
  options: { query?: string; tag?: string | null }
): DayNote[] {
  const q = (options.query || "").trim().toLowerCase();
  const tag = (options.tag || "").trim().toLowerCase();

  return Object.values(dayNotes)
    .filter((entry) => isNonEmptyDiaryEntry(entry))
    .filter((entry) => {
      if (tag) {
        const hasTag = (entry.tags || []).some(
          (t) => t.toLowerCase() === tag
        );
        if (!hasTag) return false;
      }
      if (!q) return true;
      const inTags = (entry.tags || []).some((t) =>
        t.toLowerCase().includes(q)
      );
      return (
        entry.date.includes(q) ||
        (entry.title || "").toLowerCase().includes(q) ||
        entry.note.toLowerCase().includes(q) ||
        (entry.prompt || "").toLowerCase().includes(q) ||
        inTags
      );
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function countDiaryWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function getDayCompletedSnapshot(
  dateKey: string,
  habits: Habit[],
  logsByDate: HabitLogsByDate,
  tasks: PlannerTask[],
  projects: Project[]
): {
  completedHabits: Array<{
    habit: Habit;
    value: number;
    minSnap: number;
    stretched: boolean;
  }>;
  completedTasks: Array<{ task: PlannerTask; projectName?: string }>;
} {
  const habitById = new Map(habits.map((h) => [h.id, h]));
  const dayLogs = logsByDate[dateKey] || {};
  const completedHabits: Array<{
    habit: Habit;
    value: number;
    minSnap: number;
    stretched: boolean;
  }> = [];

  for (const log of Object.values(dayLogs)) {
    const status = deriveHabitLogStatus(log);
    if (!status.completed) continue;
    const habit = habitById.get(log.habitId);
    if (!habit) continue;
    completedHabits.push({
      habit,
      value: log.value,
      minSnap: log.minTargetSnapshot,
      stretched: status.stretched && habit.type !== "boolean",
    });
  }

  const projectNames = new Map(projects.map((p) => [p.id, p.name]));
  const completedTasks = tasks
    .filter((t) => t.completed && t.completedDate === dateKey)
    .map((task) => ({
      task,
      projectName: task.projectId ? projectNames.get(task.projectId) : undefined,
    }));

  return { completedHabits, completedTasks };
}
