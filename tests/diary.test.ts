import { describe, expect, it } from "vitest";
import {
  collectDiaryTags,
  countDiaryWords,
  filterDiaryEntries,
  getDayCompletedSnapshot,
  getMonthCalendarCells,
  getOnThisDayEntries,
} from "@/lib/diary";
import { buildHabitLogDocId, HabitLogsByDate } from "@/lib/scoring";
import { DayNote, Habit, PlannerTask, Project } from "@/types/tracker";

describe("diary utilities, On This Day, search/tags, and daily activity snapshot", () => {
  const sampleNotes: Record<string, DayNote> = {
    "2025-01-15": {
      date: "2025-01-15",
      mood: "good",
      title: "Two years ago",
      note: "Started learning Next.js routing.",
      tags: ["coding", "growth"],
      prompt: "What moved the needle?",
      updatedAt: "2025-01-15T20:00:00Z",
    },
    "2026-01-15": {
      date: "2026-01-15",
      mood: "great",
      title: "Last year win",
      note: "Shipped side project prototype.",
      tags: ["build", "coding"],
      updatedAt: "2026-01-15T21:00:00Z",
    },
    "2027-01-15": {
      date: "2027-01-15",
      mood: "great",
      title: "Today's launch",
      note: "Built the full Diary module with autosave.",
      tags: ["build", "reflection"],
      updatedAt: "2027-01-15T18:00:00Z",
    },
    "2027-01-10": {
      date: "2027-01-10",
      mood: null,
      note: "Legacy journal note preserved.",
      updatedAt: "2027-01-10T18:00:00Z",
    },
  };

  it("finds On This Day entries across prior years without including current date", () => {
    const past = getOnThisDayEntries(sampleNotes, "2027-01-15");
    expect(past.map((d) => d.date)).toEqual(["2026-01-15", "2025-01-15"]);
  });

  it("collects tags and filters entries by search query and tag", () => {
    const tags = collectDiaryTags(sampleNotes);
    expect(tags.map((t) => `${t.tag}:${t.count}`)).toContain("coding:2");
    expect(tags.map((t) => `${t.tag}:${t.count}`)).toContain("build:2");

    const filteredByTag = filterDiaryEntries(sampleNotes, { tag: "coding" });
    expect(filteredByTag.map((e) => e.date)).toEqual([
      "2026-01-15",
      "2025-01-15",
    ]);

    const filteredBySearch = filterDiaryEntries(sampleNotes, {
      query: "legacy journal",
    });
    expect(filteredBySearch.map((e) => e.date)).toEqual(["2027-01-10"]);
  });

  it("generates accurate 7-column calendar cells and word counts", () => {
    const cells = getMonthCalendarCells("2027-02");
    expect(cells.length % 7).toBe(0);
    expect(cells.filter(Boolean)).toHaveLength(28);
    expect(cells[1]).toBe("2027-02-01"); // Feb 1, 2027 is Monday (index 1)
    expect(countDiaryWords("  one two\nthree  ")).toBe(3);
  });

  it("computes completed habits and tasks snapshot for a diary date", () => {
    const habit: Habit = {
      id: "h1",
      schemaVersion: 2,
      title: "Read Book",
      description: "",
      type: "count",
      unit: "pages",
      minTarget: 3,
      stretchTarget: 10,
      startDate: "2027-01-01",
      pinned: true,
      archived: false,
      archivedAt: null,
      createdAt: "2027-01-01T00:00:00Z",
      updatedAt: "2027-01-01T00:00:00Z",
    };
    const logsByDate: HabitLogsByDate = {
      "2027-01-15": {
        h1: {
          id: buildHabitLogDocId("2027-01-15", "h1"),
          schemaVersion: 2,
          habitId: "h1",
          date: "2027-01-15",
          habitType: "count",
          value: 12,
          minTargetSnapshot: 3,
          stretchTargetSnapshot: 10,
          note: "",
          updatedAt: "2027-01-15T19:00:00Z",
        },
      },
    };
    const proj: Project = {
      id: "p1",
      schemaVersion: 2,
      name: "Tracker App",
      description: "",
      status: "active",
      startDate: "2027-01-01",
      deadline: null,
      links: [],
      notes: [],
      archived: false,
      archivedAt: null,
      createdAt: "2027-01-01T00:00:00Z",
      updatedAt: "2027-01-01T00:00:00Z",
    };
    const task: PlannerTask = {
      id: "t1",
      schemaVersion: 2,
      title: "Ship Diary Tab",
      description: "",
      priority: "high",
      tag: "Dev",
      deadline: "2027-01-15",
      projectId: "p1",
      completed: true,
      completedAt: "2027-01-15T17:00:00Z",
      completedDate: "2027-01-15",
      createdAt: "2027-01-15T09:00:00Z",
    };

    const snap = getDayCompletedSnapshot(
      "2027-01-15",
      [habit],
      logsByDate,
      [task],
      [proj]
    );
    expect(snap.completedHabits).toHaveLength(1);
    expect(snap.completedHabits[0].stretched).toBe(true);
    expect(snap.completedTasks).toHaveLength(1);
    expect(snap.completedTasks[0].projectName).toBe("Tracker App");
  });
});
