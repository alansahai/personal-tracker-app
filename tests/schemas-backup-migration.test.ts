import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  backupFileSchema,
  calendarEventSchema,
  habitLogSchema,
  habitSchema,
  normalizeAchievement,
  normalizeCalendarEvent,
  normalizeDayNote,
  normalizeExpense,
  normalizeExpenseSettings,
  normalizeGoal,
  normalizeMeetingNote,
  normalizeMeetingSettings,
  normalizeProject,
  normalizeTask,
  normalizeWeeklyReview,
  plannerTaskSchema,
  projectSchema,
} from "@/lib/schemas";
import { buildMigrationDryRunPlan } from "@/lib/migration";
import {
  exportHabitLogsToCsv,
  exportTasksToCsv,
  parseAndValidateBackupJson,
} from "@/lib/backup";
import { UserProfile } from "@/types/tracker";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - ESM helper script tested directly
import {
  decodeDocument,
  encodeDocumentFields,
  listAllDocs,
} from "../scripts/firestore-rest-helpers.mjs";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - ESM rollback script tested directly
import { copyHabitLogsBackToLegacyLogs } from "../scripts/rollback-habitlogs-to-logs.mjs";

const DEFAULT_PROFILE: UserProfile = {
  schemaVersion: 2,
  displayName: "Alan S",
  handle: "@alansahai",
  motto: "Focus",
  heatmapTheme: "github-green",
  colorMode: "dark",
  targetYear: 2027,
  createdAt: "2026-12-31T10:00:00.000Z",
};

describe("schemas, migration dry run, CSV/JSON export, pagination & gitignore", () => {
  it("validates habitLogs schema and rejects mismatched docId or invalid dates", () => {
    const valid = habitLogSchema.safeParse({
      id: "2027-01-01__h1",
      schemaVersion: 2,
      habitId: "h1",
      date: "2027-01-01",
      habitType: "count",
      value: 5,
      minTargetSnapshot: 3,
      stretchTargetSnapshot: 10,
      note: "Ch 1",
      updatedAt: "2027-01-01T10:00:00.000Z",
    });
    expect(valid.success).toBe(true);

    const badId = habitLogSchema.safeParse({
      id: "2027-01-01__wrong",
      schemaVersion: 2,
      habitId: "h1",
      date: "2027-01-01",
      habitType: "count",
      value: 5,
      minTargetSnapshot: 3,
      stretchTargetSnapshot: 10,
      note: "",
      updatedAt: "2027-01-01T10:00:00.000Z",
    });
    expect(badId.success).toBe(false);

    const badDate = habitSchema.safeParse({
      id: "h1",
      schemaVersion: 2,
      title: "Test",
      description: "",
      type: "boolean",
      unit: "day",
      minTarget: 1,
      stretchTarget: 1,
      startDate: "2027-02-30",
      pinned: true,
      archived: false,
      archivedAt: null,
      createdAt: "2027-01-01T00:00:00.000Z",
      updatedAt: "2027-01-01T00:00:00.000Z",
    });
    expect(badDate.success).toBe(false);

    const badTask = plannerTaskSchema.safeParse({
      id: "t1",
      title: "",
      deadline: "not-a-date",
      createdAt: "2027-01-01T00:00:00.000Z",
    });
    expect(badTask.success).toBe(false);
  });

  it("dry run reports assumed startDates, target snapshots, and idempotent skips", () => {
    const plan = buildMigrationDryRunPlan({
      rawProfile: {
        displayName: "Alan S",
        handle: "@alansahai",
        motto: "Keep shipping",
        heatmapTheme: "github-green",
        colorMode: "dark",
        targetYear: 2027,
        createdAt: "2027-01-05T10:00:00.000Z",
      },
      rawHabits: [
        {
          id: "read-book",
          data: {
            title: "Read Book",
            description: "",
            type: "count",
            unit: "pages",
            minTarget: 3,
            stretchTarget: 12,
            pinned: true,
            archived: false,
            createdAt: "2027-01-05T10:00:00.000Z",
            updatedAt: "2027-01-05T10:00:00.000Z",
          },
        },
      ],
      rawLegacyLogs: [
        {
          id: "2027-01-02",
          data: {
            date: "2027-01-02",
            updatedAt: "2027-01-02T20:00:00.000Z",
            entries: {
              "read-book": {
                completed: true,
                value: 6,
                note: "Atomic Habits",
                updatedAt: "2027-01-02T20:00:00.000Z",
              },
            },
          },
        },
        {
          id: "2027-01-06",
          data: {
            date: "2027-01-06",
            updatedAt: "2027-01-06T20:00:00.000Z",
            entries: {
              "read-book": {
                completed: true,
                value: 15,
                updatedAt: "2027-01-06T20:00:00.000Z",
              },
            },
          },
        },
      ],
      existingHabitLogs: [
        {
          id: "2027-01-06__read-book",
          data: {
            schemaVersion: 2,
            habitId: "read-book",
            date: "2027-01-06",
            habitType: "count",
            value: 20,
            minTargetSnapshot: 3,
            stretchTargetSnapshot: 12,
            note: "Already in v2",
            updatedAt: "2027-01-06T21:00:00.000Z",
          },
        },
      ],
      rawTasks: [
        {
          id: "t1",
          data: {
            title: "Ship phase 1",
            description: "",
            priority: "high",
            tag: "Dev",
            deadline: "2027-01-10",
            completed: true,
            completedAt: "2027-01-09T12:00:00.000Z",
            createdAt: "2027-01-05T10:00:00.000Z",
          },
        },
      ],
      defaultProfile: DEFAULT_PROFILE,
      fallbackTodayKey: "2027-01-10",
    });

    // Backfilled log on 2027-01-02 predates createdAt 2027-01-05 -> assumedStartDate should be 2027-01-02
    expect(plan.habits[0].assumedStartDate).toBe("2027-01-02");
    expect(plan.summary.logsToCreate).toBe(1);
    expect(plan.summary.logsSkippedExisting).toBe(1);
    expect(plan.logs[0].assumedMinTargetSnapshot).toBe(3);
    expect(plan.logs[0].assumedStretchTargetSnapshot).toBe(12);
    expect(plan.tasks[0].needsUpdate).toBe(true);
    expect(plan.tasks[0].assumedCompletedDate).toBe("2027-01-09");
  });

  it("exports CSV with proper RFC-4180 quoting and parses valid JSON backups", () => {
    const csv = exportHabitLogsToCsv(
      [
        {
          id: "2027-01-01__h1",
          schemaVersion: 2,
          habitId: "h1",
          date: "2027-01-01",
          habitType: "count",
          value: 10,
          minTargetSnapshot: 3,
          stretchTargetSnapshot: 10,
          note: 'Read "Atomic, Habits"',
          updatedAt: "2027-01-01T12:00:00.000Z",
        },
      ],
      [
        {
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
          createdAt: "2027-01-01T00:00:00.000Z",
          updatedAt: "2027-01-01T00:00:00.000Z",
        },
      ]
    );
    expect(csv).toContain('"Read ""Atomic, Habits"""');
    expect(csv).toContain(",true,true,");

    const taskCsv = exportTasksToCsv([
      {
        id: "t1",
        schemaVersion: 2,
        title: "Deploy, verify",
        description: "",
        priority: "high",
        tag: "Dev",
        deadline: "2027-01-05",
        completed: false,
        completedAt: null,
        completedDate: null,
        createdAt: "2027-01-01T00:00:00.000Z",
      },
    ]);
    expect(taskCsv).toContain('"Deploy, verify"');

    const backup = parseAndValidateBackupJson(
      JSON.stringify({
        exportedAt: "2027-01-01T00:00:00.000Z",
        schemaVersion: 1,
        projectId: "alan-personal-tracker",
        uid: "u1",
        email: "alansahai123@gmail.com",
        profile: null,
        habits: [],
        logs: [],
        tasks: [],
      })
    );
    expect(backupFileSchema.safeParse(backup).success).toBe(true);
    expect(() => parseAndValidateBackupJson("{bad json")).toThrow();
  });

  it("export helper listAllDocs pages through all documents across multiple nextPageTokens", async () => {
    const pages: Record<string, { documents: unknown[]; nextPageToken?: string }> = {
      "": {
        documents: [
          {
            name: "projects/p/databases/(default)/documents/users/u/logs/2027-01-01",
            fields: { date: { stringValue: "2027-01-01" } },
          },
          {
            name: "projects/p/databases/(default)/documents/users/u/logs/2027-01-02",
            fields: { date: { stringValue: "2027-01-02" } },
          },
        ],
        nextPageToken: "page2",
      },
      page2: {
        documents: [
          {
            name: "projects/p/databases/(default)/documents/users/u/logs/2027-01-03",
            fields: { date: { stringValue: "2027-01-03" } },
          },
        ],
        nextPageToken: "page3",
      },
      page3: {
        documents: [
          {
            name: "projects/p/databases/(default)/documents/users/u/logs/2027-01-04",
            fields: { date: { stringValue: "2027-01-04" } },
          },
        ],
      },
    };

    const mockFetch = (async (input: RequestInfo | URL) => {
      const url =
        input instanceof URL ? input : new URL(typeof input === "string" ? input : input.url);
      const token = url.searchParams.get("pageToken") || "";
      return new Response(JSON.stringify(pages[token]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const docs = await listAllDocs(
      "https://firestore.googleapis.com/v1/projects/p/databases/(default)/documents",
      "users/u/logs",
      "tok",
      mockFetch,
      2
    );

    expect(docs.map((d: { id: string }) => d.id)).toEqual([
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
    ]);
  });

  it("confirms /keys/ and /backups/ are listed in .gitignore", () => {
    const gitignore = fs.readFileSync(
      path.resolve(process.cwd(), ".gitignore"),
      "utf8"
    );
    expect(gitignore).toMatch(/^\/keys\/$/m);
    expect(gitignore).toMatch(/^\/backups\/$/m);
    expect(gitignore).toMatch(/^\*\.adminsdk\*\.json$/m);
  });

  it("rollback copyHabitLogsBackToLegacyLogs copies post-cutover habitLogs back to logs/ without deleting habitLogs/", async () => {
    const patchedBodies: Array<{ url: string; body: Record<string, unknown> }> =
      [];
    const deletedUrls: string[] = [];

    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = typeof input === "string" ? input : input.toString();
      const method = init?.method || "GET";
      if (method === "DELETE") {
        deletedUrls.push(urlStr);
        return new Response("{}", { status: 200 });
      }
      if (method === "PATCH") {
        patchedBodies.push({
          url: urlStr,
          body: JSON.parse(String(init?.body || "{}")),
        });
        return new Response("{}", { status: 200 });
      }
      if (urlStr.includes("/habitLogs")) {
        return new Response(
          JSON.stringify({
            documents: [
              {
                name: "projects/p/databases/(default)/documents/users/u1/habitLogs/2027-01-03__read",
                fields: encodeDocumentFields({
                  schemaVersion: 2,
                  habitId: "read",
                  date: "2027-01-03",
                  habitType: "count",
                  value: 7,
                  minTargetSnapshot: 3,
                  stretchTargetSnapshot: 10,
                  note: "Post-cutover entry",
                  updatedAt: "2027-01-03T18:00:00.000Z",
                }),
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ documents: [] }), { status: 200 });
    }) as typeof fetch;

    const result = await copyHabitLogsBackToLegacyLogs({
      firestoreBase:
        "https://firestore.googleapis.com/v1/projects/p/databases/(default)/documents",
      uid: "u1",
      token: "tok",
      fetchImpl: mockFetch,
    });

    expect(result).toEqual({
      habitLogsRead: 1,
      copiedEntries: 1,
      datesUpdated: 1,
    });
    expect(deletedUrls).toEqual([]);
    expect(patchedBodies).toHaveLength(1);
    expect(patchedBodies[0].url).toContain("/users/u1/logs/2027-01-03");
    const decoded = decodeDocument({
      name: "projects/p/databases/(default)/documents/users/u1/logs/2027-01-03",
      fields: patchedBodies[0].body.fields,
    }) as unknown as { entries: Record<string, unknown> };
    expect(decoded.entries.read).toEqual({
      completed: true,
      value: 7,
      note: "Post-cutover entry",
      updatedAt: "2027-01-03T18:00:00.000Z",
    });
  });

  it("normalizes DayNote, WeeklyReview, and Goal schemas safely", () => {
    const validNote = normalizeDayNote("2027-01-10", {
      mood: "great",
      note: "Closed sprint cleanly",
      updatedAt: "2027-01-10T21:00:00.000Z",
    });
    expect(validNote?.mood).toBe("great");
    expect(validNote?.note).toBe("Closed sprint cleanly");

    const invalidDateNote = normalizeDayNote("2027-02-30", {
      mood: "good",
      note: "Invalid date",
    });
    expect(invalidDateNote).toBeNull();

    const weirdMoodNote = normalizeDayNote("2027-01-11", {
      mood: "unknown",
      note: "Mood optional",
      updatedAt: "2027-01-11T10:00:00.000Z",
    });
    expect(weirdMoodNote?.mood).toBeNull();

    const review = normalizeWeeklyReview("2027-W02", {
      startKey: "2027-01-11",
      endKey: "2027-01-17",
      highlight: "Consistent mornings",
      noteForNextWeek: "Prep Sunday night",
      updatedAt: "2027-01-17T20:00:00.000Z",
    });
    expect(review?.weekKey).toBe("2027-W02");
    expect(normalizeWeeklyReview("bad-week", {})).toBeNull();

    const goal = normalizeGoal("g1", {
      title: "Read 12 books",
      year: 2027,
      period: "annual",
      targetDate: "2027-12-31",
      milestones: [{ id: "m1", title: "Book 1", done: true }],
    });
    expect(goal.period).toBe("annual");
    expect(goal.milestones).toHaveLength(1);

    const parsedBackup = parseAndValidateBackupJson(
      JSON.stringify({
        exportedAt: "2027-01-20T00:00:00.000Z",
        schemaVersion: 2,
        projectId: "demo-personal-tracker",
        uid: "u1",
        email: "alansahai123@gmail.com",
        habits: [],
        tasks: [],
        restDays: [{ id: "2027-01-15", date: "2027-01-15", reason: "Break" }],
        goals: [{ id: "g1", title: "Ship V2", year: 2027 }],
        weeklyReviews: [{ id: "2027-W02", weekKey: "2027-W02" }],
        dayNotes: [{ id: "2027-01-10", date: "2027-01-10", note: "Good" }],
      })
    );
    expect(parsedBackup.restDays).toHaveLength(1);
    expect(parsedBackup.goals).toHaveLength(1);
    expect(parsedBackup.weeklyReviews).toHaveLength(1);
    expect(parsedBackup.dayNotes).toHaveLength(1);
  });

  it("validates Project schema, project-linked task fields, and safe external URLs", () => {
    const validProject = projectSchema.safeParse({
      id: "p1",
      schemaVersion: 2,
      name: "Personal Tracker v2",
      description: "Build projects module",
      status: "active",
      startDate: "2027-01-01",
      deadline: "2027-02-15",
      links: [{ id: "l1", label: "GitHub", url: "https://github.com/alansahai/personal-tracker-app" }],
      notes: [
        {
          id: "n1",
          date: "2027-01-02",
          summary: "Designed schema",
          blocker: "Waiting on test run",
          createdAt: "2027-01-02T10:00:00.000Z",
        },
      ],
      archived: false,
      archivedAt: null,
      createdAt: "2027-01-01T00:00:00.000Z",
      updatedAt: "2027-01-02T10:00:00.000Z",
    });
    expect(validProject.success).toBe(true);

    const xssProject = projectSchema.safeParse({
      id: "p-bad",
      schemaVersion: 2,
      name: "Bad URL",
      description: "",
      status: "active",
      startDate: "2027-01-01",
      deadline: null,
      links: [{ id: "l1", label: "Bad", url: "javascript:alert(1)" }],
      notes: [],
      archived: false,
      archivedAt: null,
      createdAt: "2027-01-01T00:00:00.000Z",
      updatedAt: "2027-01-01T00:00:00.000Z",
    });
    expect(xssProject.success).toBe(false);

    const normProj = normalizeProject("p2", {
      name: "Archive Check",
      status: "completed",
      archived: true,
      links: [{ id: "l1", label: "Bad", url: "ftp://example.com" }],
    }, "2027-01-05");
    expect(normProj.archived).toBe(true);
    expect(normProj.archivedAt).toBe("2027-01-05");
    expect(normProj.links).toEqual([]);

    const normTask = normalizeTask("t-proj", {
      title: "Reminder Check",
      deadline: "2027-01-08T09:30",
      projectId: "p1",
      isReminder: true,
      reminderMinutesBefore: 60,
      createdAt: "2027-01-01T00:00:00.000Z",
    });
    expect(normTask.projectId).toBe("p1");
    expect(normTask.isReminder).toBe(true);
    expect(normTask.reminderMinutesBefore).toBe(60);

    const normExp = normalizeExpense("e1", {
      amountPaise: 14999,
      categoryId: "food",
      paymentMethod: "upi",
      date: "2027-01-12",
      note: "Coffee",
    });
    expect(normExp?.amountPaise).toBe(14999);
    expect(normalizeExpense("bad", { amountPaise: 12.5 })).toBeNull();
    const expCfg = normalizeExpenseSettings({});
    expect(expCfg.categories.length).toBeGreaterThan(0);

    const longDiary = normalizeDayNote("2027-01-15", {
      mood: "good",
      title: "Deep work session",
      note: "A".repeat(4000),
      tags: ["DeepWork", "Coding", "deepwork"],
      prompt: "What moved the needle?",
      updatedAt: "2027-01-15T18:00:00.000Z",
    });
    expect(longDiary?.note).toHaveLength(4000);
    expect(longDiary?.title).toBe("Deep work session");
    expect(longDiary?.tags).toEqual(["deepwork", "coding"]);
    expect(longDiary?.prompt).toBe("What moved the needle?");

    const ach = normalizeAchievement("a1", {
      title: "Winner Hackathon",
      type: "hackathon",
      date: "2027-01-19",
      issuer: "MLH",
      tags: ["Web", "NextJS"],
      links: [{ id: "l1", label: "Showcase", url: "https://example.com" }],
    });
    expect(ach?.type).toBe("hackathon");
    expect(ach?.tags).toEqual(["web", "nextjs"]);
    expect(ach?.links).toHaveLength(1);

    const calEv = calendarEventSchema.safeParse({
      id: "gcal_1",
      schemaVersion: 2,
      googleEventId: "ev_1",
      calendarId: "#contacts@group.v.calendar.google.com",
      calendarName: "Birthdays",
      title: "Alex's Birthday",
      description: "",
      location: "",
      allDay: true,
      startDate: "2027-01-15",
      endDate: "2027-01-15",
      startDateTime: null,
      endDateTime: null,
      isBirthday: true,
      status: "confirmed",
      htmlLink: "https://calendar.google.com/event?eid=123",
      updatedAt: "2027-01-01T10:00:00.000Z",
    });
    expect(calEv.success).toBe(true);

    const normCal = normalizeCalendarEvent("gcal_2", {
      googleEventId: "ev_2",
      calendarId: "primary",
      title: "Standup",
      allDay: false,
      startDate: "2027-01-10",
      endDate: "2027-01-10",
      htmlLink: "javascript:alert(1)",
    });
    expect(normCal?.htmlLink).toBeNull();
    expect(normCal?.status).toBe("confirmed");

    const mCfg = normalizeMeetingSettings({});
    expect(mCfg.categories.map((c) => c.id)).toContain("church");
    const normMeeting = normalizeMeetingNote("m1", {
      title: "Youth Choir Meeting",
      categoryId: "church",
      date: "2027-01-02",
      startTime: "18:30",
      attendees: ["Alan", "Alan", "Grace"],
      decisions: ["Confirmed Saturday rehearsal"],
      actionItems: [{ id: "a1", text: "Send song sheet", dueDate: "2027-01-04" }],
      tags: ["Choir", "Youth", "choir"],
    });
    expect(normMeeting?.attendees).toEqual(["Alan", "Grace"]);
    expect(normMeeting?.tags).toEqual(["choir", "youth"]);
    expect(normMeeting?.actionItems[0]?.dueDate).toBe("2027-01-04");
    expect(
      backupFileSchema.safeParse({
        exportedAt: "2027-01-02T10:00:00.000Z",
        schemaVersion: 2,
        projectId: "demo",
        uid: "u1",
        email: "alansahai123@gmail.com",
      }).success
    ).toBe(true);
  });
});
