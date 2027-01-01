import { describe, it, expect } from "vitest";
import { computeGoalProgress, getGoalPeriodBounds } from "@/lib/goals";
import { buildHabitLogDocId, HabitLogsByDate } from "@/lib/scoring";
import { Goal, Habit, PlannerTask, Project } from "@/types/tracker";

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: "h1",
    schemaVersion: 2,
    title: "Deep Work",
    description: "",
    type: "duration",
    unit: "min",
    minTarget: 30,
    stretchTarget: 60,
    startDate: "2027-01-01",
    schedule: { kind: "daily" },
    pinned: false,
    archived: false,
    archivedAt: null,
    createdAt: "2027-01-01T00:00:00Z",
    updatedAt: "2027-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeTask(overrides: Partial<PlannerTask> = {}): PlannerTask {
  return {
    id: "t1",
    schemaVersion: 2,
    title: "Ship portfolio v2",
    description: "",
    priority: "high",
    tag: "Work",
    deadline: "2027-03-15",
    completed: false,
    completedAt: null,
    completedDate: null,
    createdAt: "2027-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeGoal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: "g1",
    schemaVersion: 2,
    title: "Master TypeScript & Architecture",
    description: "",
    year: 2027,
    period: "Q1",
    targetDate: "2027-03-31",
    linkedHabitIds: [],
    linkedTaskIds: [],
    milestones: [],
    completed: false,
    createdAt: "2027-01-01T00:00:00Z",
    updatedAt: "2027-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("goals and milestones", () => {
  it("computes annual and quarterly bounds", () => {
    expect(getGoalPeriodBounds(2028, "annual")).toEqual({
      startKey: "2028-01-01",
      endKey: "2028-12-31",
    });
    expect(getGoalPeriodBounds(2028, "Q1")).toEqual({
      startKey: "2028-01-01",
      endKey: "2028-03-31",
    });
    expect(getGoalPeriodBounds(2027, "Q3")).toEqual({
      startKey: "2027-07-01",
      endKey: "2027-09-30",
    });
  });

  it("marks a milestone + task goal on track when pacing matches elapsed time", () => {
    const goal = makeGoal({
      period: "Q1",
      targetDate: "2027-03-31",
      linkedTaskIds: ["t1", "t2"],
      milestones: [
        { id: "m1", title: "Spec", done: true },
        { id: "m2", title: "Build", done: false },
      ],
    });
    const tasks = [
      makeTask({ id: "t1", completed: true, completedDate: "2027-01-20" }),
      makeTask({ id: "t2", completed: false }),
    ];

    // 2027-02-14 is ~50% through Q1 (45/90 days); 50% milestone + 50% tasks = 50% progress
    const res = computeGoalProgress(goal, [], tasks, {}, {}, "2027-02-14");
    expect(res.progressPercent).toBe(50);
    expect(res.status).toBe("on_track");
    expect(res.milestonesDone).toBe(1);
    expect(res.tasksDone).toBe(1);
  });

  it("marks a goal behind when time elapsed significantly exceeds progress", () => {
    const goal = makeGoal({
      period: "Q1",
      targetDate: "2027-03-31",
      milestones: [
        { id: "m1", title: "M1", done: false },
        { id: "m2", title: "M2", done: false },
        { id: "m3", title: "M3", done: false },
        { id: "m4", title: "M4", done: false },
      ],
    });
    const res = computeGoalProgress(goal, [], [], {}, {}, "2027-03-20");
    expect(res.progressPercent).toBe(0);
    expect(res.expectedPercent).toBeGreaterThan(80);
    expect(res.status).toBe("behind");
  });

  it("scores habit-linked goals with rest days and weekly_count schedules fairly", () => {
    const habit = makeHabit({
      id: "h1",
      schedule: { kind: "weekly_count", timesPerWeek: 3 },
      startDate: "2027-01-04",
    });
    const goal = makeGoal({
      period: "Q1",
      linkedHabitIds: ["h1"],
    });
    const logsByDate: HabitLogsByDate = {};
    for (const dateKey of ["2027-01-04", "2027-01-06", "2027-01-08"]) {
      logsByDate[dateKey] = {
        h1: {
          id: buildHabitLogDocId(dateKey, "h1"),
          schemaVersion: 2,
          date: dateKey,
          habitId: "h1",
          habitType: "duration",
          value: 45,
          minTargetSnapshot: 30,
          stretchTargetSnapshot: 60,
          note: "",
          updatedAt: `${dateKey}T10:00:00Z`,
        },
      };
    }

    const res = computeGoalProgress(goal, [habit], [], logsByDate, {}, "2027-01-10");
    expect(res.habitCompletedUnits).toBe(3);
    expect(res.habitExpectedUnits).toBe(3);
    expect(res.progressPercent).toBe(100);
    expect(res.status).toBe("on_track");
  });

  it("detects upcoming quarters cleanly", () => {
    const goal = makeGoal({
      period: "Q4",
      year: 2027,
      targetDate: "2027-12-31",
    });
    const res = computeGoalProgress(goal, [], [], {}, {}, "2027-04-01");
    expect(res.status).toBe("upcoming");
  });

  it("scores goals linked to projects from project status and project tasks", () => {
    const projectA: Project = {
      id: "p1",
      schemaVersion: 2,
      name: "Tracker App",
      description: "",
      status: "completed",
      startDate: "2027-01-01",
      deadline: "2027-02-01",
      links: [],
      notes: [],
      archived: false,
      archivedAt: null,
      createdAt: "2027-01-01T00:00:00Z",
      updatedAt: "2027-01-20T00:00:00Z",
    };
    const projectB: Project = {
      ...projectA,
      id: "p2",
      name: "API Refactor",
      status: "active",
    };
    const goal = makeGoal({
      period: "Q1",
      linkedProjectIds: ["p1", "p2"],
    });
    const tasks: PlannerTask[] = [
      makeTask({ id: "tp1", projectId: "p2", completed: true, completedDate: "2027-01-10" }),
      makeTask({ id: "tp2", projectId: "p2", completed: false }),
    ];

    const res = computeGoalProgress(goal, [], tasks, {}, {}, "2027-02-10", [
      projectA,
      projectB,
    ]);
    // p1=1.0, p2=0.5 => average 0.75 => 75%
    expect(res.projectsTotal).toBe(2);
    expect(res.projectsDone).toBe(1);
    expect(res.progressPercent).toBe(75);
    expect(res.status).toBe("on_track");
  });
});
