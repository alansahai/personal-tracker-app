import fs from "node:fs";
import path from "node:path";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
  exportUserDataReadOnly,
  importBackupToFirestore,
  parseAndValidateBackupJson,
} from "@/lib/backup";
import {
  executeMigrationPlan,
  generateFirestoreMigrationDryRun,
} from "@/lib/migration";
import { CURRENT_SCHEMA_VERSION, UserProfile } from "@/types/tracker";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - ESM helper script tested directly against emulator
import { copyHabitLogsBackToLegacyLogs } from "../scripts/rollback-habitlogs-to-logs.mjs";

const PROJECT_ID = "demo-personal-tracker";
const OWNER_UID = "alan-uid-1";
const OWNER_EMAIL = "alansahai123@gmail.com";

const DEFAULT_PROFILE: UserProfile = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  displayName: "Alan S",
  handle: "@alansahai",
  motto: "Focus",
  heatmapTheme: "github-green",
  colorMode: "dark",
  targetYear: 2027,
  createdAt: "2026-12-31T10:00:00.000Z",
};

let testEnv: RulesTestEnvironment;

function ownerDb() {
  return testEnv
    .authenticatedContext(OWNER_UID, {
      email: OWNER_EMAIL,
      email_verified: true,
    })
    .firestore();
}

function unverifiedOwnerDb() {
  return testEnv
    .authenticatedContext(OWNER_UID, {
      email: OWNER_EMAIL,
      email_verified: false,
    })
    .firestore();
}

function strangerDb() {
  return testEnv
    .authenticatedContext("stranger-uid", {
      email: "stranger@gmail.com",
      email_verified: true,
    })
    .firestore();
}

describe("Firestore Security Rules, V1 Compatibility, Migration, Backup Restore & Rollback", () => {
  beforeAll(async () => {
    const rules = fs.readFileSync(
      path.resolve(process.cwd(), "firestore.rules"),
      "utf8"
    );
    const hostPort = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
    const [host, portStr] = hostPort.split(":");
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        rules,
        host,
        port: Number(portStr) || 8080,
      },
    });
  });

  afterEach(async () => {
    await testEnv.clearFirestore();
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  it("enforces owner email AND email_verified == true", async () => {
    const profileData = {
      schemaVersion: 2,
      displayName: "Alan S",
      handle: "@alansahai",
      motto: "Build",
      heatmapTheme: "github-green",
      colorMode: "dark",
      targetYear: 2027,
      createdAt: "2027-01-01T00:00:00.000Z",
    };

    await assertSucceeds(
      setDoc(doc(ownerDb(), "users", OWNER_UID), profileData)
    );
    await assertFails(
      setDoc(doc(unverifiedOwnerDb(), "users", OWNER_UID), profileData)
    );
    await assertFails(getDoc(doc(unverifiedOwnerDb(), "users", OWNER_UID)));
    await assertFails(getDoc(doc(strangerDb(), "users", OWNER_UID)));
    await assertFails(
      setDoc(doc(strangerDb(), "users", "stranger-uid"), profileData)
    );
    await assertFails(
      getDoc(doc(testEnv.unauthenticatedContext().firestore(), "users", OWNER_UID))
    );
  });

  it("validates habit fields and restricts habit deletion to verified owner only", async () => {
    const db = ownerDb();
    const habitRef = doc(db, "users", OWNER_UID, "habits", "h1");

    await assertSucceeds(
      setDoc(habitRef, {
        schemaVersion: 2,
        title: "Read Book",
        description: "Daily reading",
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
      })
    );

    // Non-owner / unverified deletion MUST fail
    await assertFails(
      deleteDoc(doc(strangerDb(), "users", OWNER_UID, "habits", "h1"))
    );
    await assertFails(
      deleteDoc(doc(unverifiedOwnerDb(), "users", OWNER_UID, "habits", "h1"))
    );

    // Invalid range: stretchTarget < minTarget must fail
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "habits", "bad1"), {
        schemaVersion: 2,
        title: "Bad",
        description: "",
        type: "count",
        unit: "pages",
        minTarget: 10,
        stretchTarget: 5,
        startDate: "2027-01-01",
        pinned: false,
        archived: false,
        archivedAt: null,
        createdAt: "2027-01-01T00:00:00.000Z",
        updatedAt: "2027-01-01T00:00:00.000Z",
      })
    );

    // Verified owner CAN permanently delete a habit from the overall Habits tracker
    await assertSucceeds(deleteDoc(habitRef));
  });

  it("allows reading and updating existing V1 habits and tasks that lack new fields", async () => {
    // Seed legacy V1 documents lacking schemaVersion, startDate, archivedAt, completedDate
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      await setDoc(doc(adminDb, "users", OWNER_UID, "habits", "legacy-h1"), {
        title: "No Junk Food Today",
        description: "Legacy habit",
        type: "boolean",
        unit: "day",
        minTarget: 1,
        stretchTarget: 1,
        pinned: true,
        archived: false,
        createdAt: "2026-12-31T13:30:00.000Z",
        updatedAt: "2026-12-31T13:30:00.000Z",
      });
      await setDoc(doc(adminDb, "users", OWNER_UID, "tasks", "legacy-t1"), {
        title: "Deploy app",
        description: "Push to Vercel",
        priority: "high",
        tag: "Dev",
        deadline: "2027-01-02",
        completed: false,
        completedAt: null,
        createdAt: "2026-12-31T13:30:00.000Z",
      });
    });

    const db = ownerDb();
    const hSnap = await assertSucceeds(
      getDoc(doc(db, "users", OWNER_UID, "habits", "legacy-h1"))
    );
    expect(hSnap.exists()).toBe(true);

    // Updating V1 habit (e.g. changing title before migration ran) still succeeds
    await assertSucceeds(
      updateDoc(doc(db, "users", OWNER_UID, "habits", "legacy-h1"), {
        title: "No Junk Food Updated",
        updatedAt: "2027-01-01T10:00:00.000Z",
      })
    );

    const tSnap = await assertSucceeds(
      getDoc(doc(db, "users", OWNER_UID, "tasks", "legacy-t1"))
    );
    expect(tSnap.exists()).toBe(true);

    // Updating V1 task without schemaVersion/completedDate still succeeds
    await assertSucceeds(
      updateDoc(doc(db, "users", OWNER_UID, "tasks", "legacy-t1"), {
        completed: true,
        completedAt: "2027-01-01T10:00:00.000Z",
      })
    );
  });

  it("enforces habitLogs schema, blocks separate completed field, supports atomic concurrent increment, and freezes legacy logs/", async () => {
    const db = ownerDb();
    const deviceB = ownerDb();
    const logId = "2027-01-01__h1";
    const refA = doc(db, "users", OWNER_UID, "habitLogs", logId);
    const refB = doc(deviceB, "users", OWNER_UID, "habitLogs", logId);

    // Separate `completed` field on habitLogs must be rejected by rules
    await assertFails(
      setDoc(refA, {
        schemaVersion: 2,
        habitId: "h1",
        date: "2027-01-01",
        habitType: "count",
        value: 3,
        completed: true,
        minTargetSnapshot: 3,
        stretchTargetSnapshot: 10,
        note: "",
        updatedAt: "2027-01-01T08:00:00.000Z",
      })
    );

    // Concurrent atomic increments from two devices without setting `completed`
    await assertSucceeds(
      setDoc(
        refA,
        {
          schemaVersion: 2,
          habitId: "h1",
          date: "2027-01-01",
          habitType: "count",
          value: increment(2),
          minTargetSnapshot: 3,
          stretchTargetSnapshot: 10,
          note: "",
          updatedAt: "2027-01-01T08:00:00.000Z",
        },
        { merge: true }
      )
    );
    await assertSucceeds(
      setDoc(
        refB,
        {
          schemaVersion: 2,
          habitId: "h1",
          date: "2027-01-01",
          habitType: "count",
          value: increment(3),
          minTargetSnapshot: 3,
          stretchTargetSnapshot: 10,
          note: "",
          updatedAt: "2027-01-01T08:01:00.000Z",
        },
        { merge: true }
      )
    );

    const finalSnap = await getDoc(refA);
    expect(finalSnap.data()?.value).toBe(5);
    expect(finalSnap.data()?.completed).toBeUndefined();
    await assertFails(deleteDoc(refA));

    // Legacy logs/ must be read-only (old cached PWA cannot write to logs/, nor delete it)
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "users", OWNER_UID, "logs", "2027-01-01"), {
        date: "2027-01-01",
        updatedAt: "2027-01-01T00:00:00.000Z",
        entries: {
          h1: { completed: true, value: 3, updatedAt: "2027-01-01T00:00:00.000Z" },
        },
      });
    });

    const legacyRef = doc(db, "users", OWNER_UID, "logs", "2027-01-01");
    await assertSucceeds(getDoc(legacyRef));
    await assertFails(
      setDoc(legacyRef, {
        date: "2027-01-01",
        entries: {},
        updatedAt: "2027-01-01T09:00:00.000Z",
      })
    );
    await assertFails(deleteDoc(legacyRef));
  });

  it("migrates V1 data idempotently, restores JSON backup with matching counts/values, and copies post-cutover habitLogs back to logs/ without deleting habitLogs/", async () => {
    // 1. Seed existing V1 production-like data
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const adminDb = ctx.firestore();
      await setDoc(doc(adminDb, "users", OWNER_UID), {
        displayName: "Alan S",
        handle: "@alansahai",
        motto: "Focus 2027",
        heatmapTheme: "github-green",
        colorMode: "dark",
        targetYear: 2027,
        createdAt: "2026-12-31T13:30:00.000Z",
      });
      await setDoc(doc(adminDb, "users", OWNER_UID, "habits", "no-junk"), {
        title: "No Junk Food Today",
        description: "Zero junk",
        type: "boolean",
        unit: "day",
        minTarget: 1,
        stretchTarget: 1,
        pinned: true,
        archived: false,
        createdAt: "2026-12-31T13:30:00.000Z",
        updatedAt: "2026-12-31T13:30:00.000Z",
      });
      await setDoc(doc(adminDb, "users", OWNER_UID, "habits", "reading"), {
        title: "Read Book",
        description: "Min 3 pages",
        type: "count",
        unit: "pages",
        minTarget: 3,
        stretchTarget: 10,
        pinned: true,
        archived: false,
        createdAt: "2027-01-01T06:00:00.000Z",
        updatedAt: "2027-01-01T06:00:00.000Z",
      });
      await setDoc(doc(adminDb, "users", OWNER_UID, "logs", "2027-01-01"), {
        date: "2027-01-01",
        updatedAt: "2027-01-01T20:00:00.000Z",
        entries: {
          "no-junk": {
            completed: true,
            value: 1,
            note: "",
            updatedAt: "2027-01-01T20:00:00.000Z",
          },
          reading: {
            completed: true,
            value: 8,
            note: "Atomic Habits",
            updatedAt: "2027-01-01T20:00:00.000Z",
          },
        },
      });
      await setDoc(doc(adminDb, "users", OWNER_UID, "tasks", "t1"), {
        title: "Finish Phase 1",
        description: "",
        priority: "high",
        tag: "Dev",
        deadline: "2027-01-03",
        completed: true,
        completedAt: "2027-01-01T10:00:00.000Z",
        createdAt: "2027-01-01T08:00:00.000Z",
      });
    });

    const db = ownerDb() as unknown as Parameters<
      typeof generateFirestoreMigrationDryRun
    >[0];

    // 2. Dry run + execute idempotent migration
    const dryRun = await generateFirestoreMigrationDryRun(
      db,
      OWNER_UID,
      DEFAULT_PROFILE
    );
    expect(dryRun.summary.habitsToUpgrade).toBe(2);
    expect(dryRun.summary.logsToCreate).toBe(2);
    expect(dryRun.summary.tasksToUpgrade).toBe(1);

    const execRes = await executeMigrationPlan(db, OWNER_UID, dryRun);
    expect(execRes.writtenOps).toBe(6); // 1 profile + 2 habits + 2 habitLogs + 1 task

    // Second run must be completely idempotent (0 writes)
    const dryRun2 = await generateFirestoreMigrationDryRun(
      db,
      OWNER_UID,
      DEFAULT_PROFILE
    );
    expect(dryRun2.summary).toEqual({
      habitsToUpgrade: 0,
      logsToCreate: 0,
      logsSkippedExisting: 2,
      tasksToUpgrade: 0,
    });

    // 3. Export backup -> wipe emulator -> restore backup -> compare counts & values
    const exported = await exportUserDataReadOnly(OWNER_UID, OWNER_EMAIL, db);
    expect(exported.habits.length).toBe(2);
    expect(exported.habitLogs.length).toBe(2);
    expect(exported.logs.length).toBe(1);
    expect(exported.tasks.length).toBe(1);

    const validated = parseAndValidateBackupJson(JSON.stringify(exported));
    await testEnv.clearFirestore();

    const dbAfterClear = ownerDb() as unknown as Parameters<
      typeof importBackupToFirestore
    >[0];
    const restoreRes = await importBackupToFirestore(
      dbAfterClear,
      OWNER_UID,
      validated,
      DEFAULT_PROFILE
    );
    expect(restoreRes).toEqual({
      restoredProfile: true,
      restoredHabits: 2,
      restoredHabitLogs: 2,
      restoredTasks: 1,
      restoredProjects: 0,
      restoredExpenses: 0,
      restoredExpenseRecurrences: 0,
      restoredExpenseSettings: false,
      restoredAchievements: 0,
      restoredMeetings: 0,
      restoredMeetingSettings: false,
      restoredCalendarEvents: 0,
      restoredRestDays: 0,
      restoredYearSummaries: 0,
      restoredGoals: 0,
      restoredWeeklyReviews: 0,
      restoredDayNotes: 0,
    });

    const restoredReadingLog = await getDoc(
      doc(ownerDb(), "users", OWNER_UID, "habitLogs", "2027-01-01__reading")
    );
    expect(restoredReadingLog.data()?.value).toBe(8);
    expect(restoredReadingLog.data()?.minTargetSnapshot).toBe(3);
    expect(restoredReadingLog.data()?.note).toBe("Atomic Habits");

    // 4. Simulate post-cutover habitLog created only in habitLogs/, then run rollback script
    await assertSucceeds(
      setDoc(
        doc(ownerDb(), "users", OWNER_UID, "habitLogs", "2027-01-02__reading"),
        {
          schemaVersion: 2,
          habitId: "reading",
          date: "2027-01-02",
          habitType: "count",
          value: 12,
          minTargetSnapshot: 3,
          stretchTargetSnapshot: 10,
          note: "Post-cutover reading",
          updatedAt: "2027-01-02T21:00:00.000Z",
        }
      )
    );

    const hostPort = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
    const rollbackRes = await copyHabitLogsBackToLegacyLogs({
      firestoreBase: `http://${hostPort}/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
      uid: OWNER_UID,
      token: "owner",
    });
    expect(rollbackRes.habitLogsRead).toBe(3);
    expect(rollbackRes.copiedEntries).toBe(3);
    expect(rollbackRes.datesUpdated).toBe(2);

    // Verify rollback copied post-cutover log into logs/2027-01-02 AND kept all habitLogs/ intact
    const rolledBackDay = await getDoc(
      doc(ownerDb(), "users", OWNER_UID, "logs", "2027-01-02")
    );
    expect(rolledBackDay.data()?.entries?.reading?.value).toBe(12);
    expect(rolledBackDay.data()?.entries?.reading?.completed).toBe(true);

    const remainingV2Logs = await getDocs(
      collection(ownerDb(), "users", OWNER_UID, "habitLogs")
    );
    expect(remainingV2Logs.size).toBe(3);
  });

  it("enforces Phase 2-4 security rules for restDays, yearSummaries, goals, weeklyReviews, and dayNotes", async () => {
    const db = ownerDb();

    // restDays valid create & delete allowed; invalid date rejected
    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "restDays", "2027-01-15"), {
        date: "2027-01-15",
        reason: "Travel",
        createdAt: "2027-01-15T08:00:00.000Z",
      })
    );
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "restDays", "bad-date"), {
        date: "bad-date",
        reason: "Bad",
        createdAt: "2027-01-15T08:00:00.000Z",
      })
    );
    await assertSucceeds(
      deleteDoc(doc(db, "users", OWNER_UID, "restDays", "2027-01-15"))
    );

    // yearSummaries valid create; delete denied
    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "yearSummaries", "2027"), {
        year: 2027,
        totalCheckIns: 100,
        activeDays: 90,
        stretchHits: 20,
        habitDaysCompleted: { h1: 90 },
        habitTotalValues: { h1: 400 },
        updatedAt: "2027-12-31T23:59:00.000Z",
      })
    );
    await assertFails(
      deleteDoc(doc(db, "users", OWNER_UID, "yearSummaries", "2027"))
    );

    // goals valid create/update/delete; invalid period rejected
    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "goals", "g1"), {
        schemaVersion: 2,
        title: "Launch 2027",
        description: "",
        year: 2027,
        period: "Q1",
        targetDate: "2027-03-31",
        linkedHabitIds: ["h1"],
        linkedTaskIds: [],
        milestones: [{ id: "m1", title: "Ship MVP", done: true }],
        completed: false,
        createdAt: "2027-01-01T00:00:00.000Z",
        updatedAt: "2027-01-02T00:00:00.000Z",
      })
    );
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "goals", "g-bad"), {
        schemaVersion: 2,
        title: "Bad period",
        description: "",
        year: 2027,
        period: "Q9",
        targetDate: "2027-03-31",
        linkedHabitIds: [],
        linkedTaskIds: [],
        milestones: [],
        completed: false,
        createdAt: "2027-01-01T00:00:00.000Z",
        updatedAt: "2027-01-01T00:00:00.000Z",
      })
    );

    // weeklyReviews valid key; delete denied
    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "weeklyReviews", "2027-W02"), {
        weekKey: "2027-W02",
        startKey: "2027-01-11",
        endKey: "2027-01-17",
        highlight: "Solid mornings",
        noteForNextWeek: "Protect Friday",
        updatedAt: "2027-01-17T20:00:00.000Z",
      })
    );
    await assertFails(
      deleteDoc(doc(db, "users", OWNER_UID, "weeklyReviews", "2027-W02"))
    );

    // dayNotes valid create/delete; invalid mood rejected; stranger denied
    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "dayNotes", "2027-01-10"), {
        date: "2027-01-10",
        mood: "great",
        note: "Focused day",
        updatedAt: "2027-01-10T22:00:00.000Z",
      })
    );
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "dayNotes", "2027-01-10"), {
        date: "2027-01-10",
        mood: "invalid-mood",
        note: "Bad mood",
        updatedAt: "2027-01-10T22:00:00.000Z",
      })
    );
    await assertFails(
      getDoc(doc(strangerDb(), "users", OWNER_UID, "dayNotes", "2027-01-10"))
    );
  });

  it("enforces Project Log rules (no delete), task projectId/reminders, and Goal linkedProjectIds", async () => {
    const db = ownerDb();

    const projRef = doc(db, "users", OWNER_UID, "projects", "p1");
    await assertSucceeds(
      setDoc(projRef, {
        schemaVersion: 2,
        name: "Personal Tracker App",
        description: "Feature expansion",
        status: "active",
        startDate: "2027-01-01",
        deadline: "2027-03-01",
        links: [{ id: "l1", label: "Repo", url: "https://github.com/alansahai/personal-tracker-app" }],
        notes: [
          {
            id: "n1",
            date: "2027-01-01",
            summary: "Started project log",
            blocker: "",
            createdAt: "2027-01-01T10:00:00.000Z",
          },
        ],
        archived: false,
        archivedAt: null,
        createdAt: "2027-01-01T09:00:00.000Z",
        updatedAt: "2027-01-01T10:00:00.000Z",
      })
    );

    // Deleting a project MUST be denied (archive instead of delete)
    await assertFails(deleteDoc(projRef));
    await assertFails(getDoc(doc(strangerDb(), "users", OWNER_UID, "projects", "p1")));

    // Invalid project status rejected
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "projects", "p-bad"), {
        schemaVersion: 2,
        name: "Bad Status",
        description: "",
        status: "deleted",
        startDate: "2027-01-01",
        deadline: null,
        links: [],
        notes: [],
        archived: false,
        archivedAt: null,
        createdAt: "2027-01-01T09:00:00.000Z",
        updatedAt: "2027-01-01T09:00:00.000Z",
      })
    );

    // Project-synced task with reminder allowed
    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "tasks", "t-proj"), {
        schemaVersion: 2,
        title: "Publish release notes",
        description: "",
        priority: "high",
        tag: "Projects",
        deadline: "2027-01-05T14:30",
        projectId: "p1",
        isReminder: true,
        reminderMinutesBefore: 30,
        recurrence: "none",
        snoozedUntil: null,
        subtasks: [],
        completed: false,
        completedAt: null,
        completedDate: null,
        createdAt: "2027-01-01T10:00:00.000Z",
      })
    );

    // Goal linking project allowed
    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "goals", "g-proj"), {
        schemaVersion: 2,
        title: "Ship Personal OS",
        description: "",
        year: 2027,
        period: "Q1",
        targetDate: "2027-03-31",
        linkedHabitIds: [],
        linkedTaskIds: ["t-proj"],
        linkedProjectIds: ["p1"],
        milestones: [],
        completed: false,
        createdAt: "2027-01-01T10:00:00.000Z",
        updatedAt: "2027-01-01T10:00:00.000Z",
      })
    );
  });

  it("enforces Expense Log INR integer paise, payment method, and sensitive-field denial rules", async () => {
    const db = ownerDb();

    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "expenses", "exp-1"), {
        schemaVersion: 2,
        amountPaise: 24550,
        categoryId: "food",
        paymentMethod: "upi",
        date: "2027-01-12",
        note: "Masala dosa",
        recurringTemplateId: null,
        occurrenceKey: null,
        createdAt: "2027-01-12T09:00:00.000Z",
        updatedAt: "2027-01-12T09:00:00.000Z",
      })
    );

    // Float paise rejected
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "expenses", "exp-float"), {
        schemaVersion: 2,
        amountPaise: 245.5,
        categoryId: "food",
        paymentMethod: "upi",
        date: "2027-01-12",
        note: "",
        createdAt: "2027-01-12T09:00:00.000Z",
        updatedAt: "2027-01-12T09:00:00.000Z",
      })
    );

    // Sensitive bank/card fields explicitly rejected
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "expenses", "exp-card"), {
        schemaVersion: 2,
        amountPaise: 50000,
        categoryId: "bills",
        paymentMethod: "card",
        date: "2027-01-12",
        note: "Bad field",
        cardNumber: "1234",
        createdAt: "2027-01-12T09:00:00.000Z",
        updatedAt: "2027-01-12T09:00:00.000Z",
      })
    );

    // Stranger cannot read owner's expenses
    await assertFails(
      getDoc(doc(strangerDb(), "users", OWNER_UID, "expenses", "exp-1"))
    );

    // expenseSettings config doc allowed; other doc IDs denied
    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "expenseSettings", "config"), {
        schemaVersion: 2,
        monthlyBudgetPaise: 2500000,
        categories: [{ id: "food", name: "Food", budgetPaise: 500000 }],
        updatedAt: "2027-01-01T00:00:00.000Z",
      })
    );
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "expenseSettings", "other"), {
        schemaVersion: 2,
        monthlyBudgetPaise: null,
        categories: [{ id: "food", name: "Food", budgetPaise: null }],
        updatedAt: "2027-01-01T00:00:00.000Z",
      })
    );
  });

  it("supports extended long Diary entries in dayNotes while preserving legacy dayNote reads/writes", async () => {
    const db = ownerDb();

    // Extended Diary document (>1000 chars, title, tags, prompt) succeeds
    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "dayNotes", "2027-01-20"), {
        date: "2027-01-20",
        mood: "great",
        title: "Full Diary Launch",
        note: "Long reflection ".repeat(150),
        tags: ["build", "reflection"],
        prompt: "What moved the needle?",
        updatedAt: "2027-01-20T21:00:00.000Z",
      })
    );

    // Oversized title (>160) fails validation
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "dayNotes", "2027-01-21"), {
        date: "2027-01-21",
        mood: null,
        title: "X".repeat(161),
        note: "ok",
        updatedAt: "2027-01-21T21:00:00.000Z",
      })
    );
  });

  it("enforces Achievement Vault rules (types, no file upload fields, owner-only)", async () => {
    const db = ownerDb();

    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "achievements", "ach-1"), {
        schemaVersion: 2,
        title: "Utility Patent Filing",
        type: "patent",
        date: "2027-01-25",
        issuer: "IPO",
        description: "Deterministic sync",
        tags: ["architecture"],
        links: [{ id: "l1", label: "Ref", url: "https://example.com" }],
        createdAt: "2027-01-25T10:00:00.000Z",
        updatedAt: "2027-01-25T10:00:00.000Z",
      })
    );

    // Invalid achievement type rejected
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "achievements", "ach-bad-type"), {
        schemaVersion: 2,
        title: "Unknown Award",
        type: "medal",
        date: "2027-01-25",
        issuer: "Org",
        description: "",
        tags: [],
        links: [],
        createdAt: "2027-01-25T10:00:00.000Z",
        updatedAt: "2027-01-25T10:00:00.000Z",
      })
    );

    // File upload keys explicitly rejected
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "achievements", "ach-file"), {
        schemaVersion: 2,
        title: "Upload Attempt",
        type: "certificate",
        date: "2027-01-25",
        issuer: "Org",
        description: "",
        tags: [],
        links: [],
        fileUrl: "https://example.com/file.pdf",
        createdAt: "2027-01-25T10:00:00.000Z",
        updatedAt: "2027-01-25T10:00:00.000Z",
      })
    );

    await assertFails(
      getDoc(doc(strangerDb(), "users", OWNER_UID, "achievements", "ach-1"))
    );
  });

  it("enforces Google Calendar event/meta validation and blocks all client access to private tokens/channels", async () => {
    const db = ownerDb();

    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "calendarEvents", "gcal_ev_1"), {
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
        isHoliday: false,
        isFromGmail: false,
        eventType: "birthday",
        reminderMinutes: 540,
        status: "confirmed",
        htmlLink: "https://calendar.google.com/event?eid=123",
        updatedAt: "2027-01-01T10:00:00.000Z",
      })
    );

    // Gmail / Gemini auto-created movie ticket event with popup reminder succeeds
    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "calendarEvents", "gcal_gmail_ticket"), {
        schemaVersion: 2,
        googleEventId: "ev_gmail_1",
        calendarId: "primary",
        calendarName: "Primary",
        title: "Flight 6E-204 to BLR",
        description: "Auto-added from Gmail",
        location: "MAA Terminal 1",
        allDay: false,
        startDate: "2027-02-20",
        endDate: "2027-02-20",
        startDateTime: "2027-02-20T08:30:00+05:30",
        endDateTime: "2027-02-20T09:40:00+05:30",
        isBirthday: false,
        isHoliday: false,
        isFromGmail: true,
        eventType: "fromGmail",
        reminderMinutes: 60,
        status: "confirmed",
        htmlLink: "https://calendar.google.com/event?eid=gmail1",
        updatedAt: "2027-01-01T10:00:00.000Z",
      })
    );

    // Negative reminderMinutes rejected
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "calendarEvents", "gcal_bad_rem"), {
        schemaVersion: 2,
        googleEventId: "ev_bad_rem",
        calendarId: "primary",
        calendarName: "Primary",
        title: "Bad Reminder",
        description: "",
        location: "",
        allDay: false,
        startDate: "2027-02-20",
        endDate: "2027-02-20",
        startDateTime: null,
        endDateTime: null,
        isBirthday: false,
        isFromGmail: true,
        eventType: "fromGmail",
        reminderMinutes: -5,
        status: "confirmed",
        htmlLink: null,
        updatedAt: "2027-01-01T10:00:00.000Z",
      })
    );

    // Non-http links rejected
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "calendarEvents", "gcal_bad_url"), {
        schemaVersion: 2,
        googleEventId: "ev_2",
        calendarId: "primary",
        calendarName: "Primary",
        title: "Bad Link",
        description: "",
        location: "",
        allDay: true,
        startDate: "2027-01-15",
        endDate: "2027-01-15",
        startDateTime: null,
        endDateTime: null,
        isBirthday: false,
        status: "confirmed",
        htmlLink: "javascript:alert(1)",
        updatedAt: "2027-01-01T10:00:00.000Z",
      })
    );

    // calendarMeta writable cleanly only for 'googleCalendar' doc (with canWrite flag)
    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "calendarMeta", "googleCalendar"), {
        schemaVersion: 2,
        connected: true,
        canWrite: true,
        email: OWNER_EMAIL,
        lastSyncedAt: "2027-01-01T10:00:00.000Z",
        lastSyncError: null,
        watchExpiresAt: "2027-01-08T10:00:00.000Z",
        calendarCount: 2,
        webhookActive: true,
        updatedAt: "2027-01-01T10:00:00.000Z",
      })
    );

    // Task with Google Calendar two-way sync fields succeeds; invalid boolean fails
    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "tasks", "task-gcal-sync"), {
        schemaVersion: 2,
        title: "Deploy Two-Way Calendar",
        description: "",
        tag: "Work",
        deadline: "2027-02-20",
        priority: "high",
        completed: false,
        completedAt: null,
        syncToGoogleCalendar: true,
        googleEventId: "gcal_ev_task_1",
        googleCalendarId: "primary",
        createdAt: "2027-01-02T10:00:00.000Z",
        updatedAt: "2027-01-02T10:00:00.000Z",
      })
    );
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "tasks", "task-gcal-bad"), {
        schemaVersion: 2,
        title: "Bad GCal Flag",
        description: "",
        tag: "Work",
        deadline: "2027-02-20",
        priority: "low",
        completed: false,
        completedAt: null,
        syncToGoogleCalendar: "yes",
        createdAt: "2027-01-02T10:00:00.000Z",
      })
    );

    // Even owner cannot read/write server-only privateIntegrations or serverGcalChannels
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "privateIntegrations", "googleCalendar"), {
        refreshToken: "secret",
      })
    );
    await assertFails(
      getDoc(doc(db, "users", OWNER_UID, "privateIntegrations", "googleCalendar"))
    );
    await assertFails(
      setDoc(doc(db, "serverGcalChannels", "ch-1"), { uid: OWNER_UID })
    );
    await assertFails(getDoc(doc(db, "serverGcalChannels", "ch-1")));
  });

  it("enforces Meeting Notes & MeetingSettings rules, allows owner delete, and blocks file uploads", async () => {
    const db = ownerDb();
    const mRef = doc(db, "users", OWNER_UID, "meetings", "meet-1");

    await assertSucceeds(
      setDoc(doc(db, "users", OWNER_UID, "meetingSettings", "config"), {
        schemaVersion: 2,
        categories: [
          { id: "church", name: "Church" },
          { id: "college", name: "College" },
          { id: "office", name: "Office" },
          { id: "youth-choir", name: "Youth Choir" },
        ],
        updatedAt: "2027-01-02T12:00:00.000Z",
      })
    );
    await assertFails(
      deleteDoc(doc(db, "users", OWNER_UID, "meetingSettings", "config"))
    );

    await assertSucceeds(
      setDoc(mRef, {
        schemaVersion: 2,
        title: "Church Youth Plan",
        categoryId: "youth-choir",
        groupName: "Youth Ministry",
        date: "2027-01-02",
        startTime: "18:30",
        endTime: "19:30",
        location: "Fellowship Hall",
        attendees: ["Alan", "Grace"],
        agenda: "Plan January retreat",
        minutes: "- Budget approved",
        decisions: ["Book venue by Tuesday"],
        actionItems: [
          {
            id: "a1",
            text: "Call venue manager",
            assignee: "Alan",
            dueDate: "2027-01-05",
            completed: false,
            linkedTaskId: null,
          },
        ],
        tags: ["retreat"],
        projectId: null,
        goalId: null,
        calendarEventId: null,
        archived: false,
        archivedAt: null,
        createdAt: "2027-01-02T12:00:00.000Z",
        updatedAt: "2027-01-02T12:30:00.000Z",
      })
    );

    // Invalid time format must be denied
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "meetings", "meet-bad-time"), {
        schemaVersion: 2,
        title: "Bad Time",
        categoryId: "office",
        groupName: "",
        date: "2027-01-02",
        startTime: "99:00",
        endTime: null,
        location: "",
        attendees: [],
        agenda: "",
        minutes: "",
        decisions: [],
        actionItems: [],
        tags: [],
        projectId: null,
        goalId: null,
        calendarEventId: null,
        archived: false,
        archivedAt: null,
        createdAt: "2027-01-02T12:00:00.000Z",
        updatedAt: "2027-01-02T12:00:00.000Z",
      })
    );

    // File upload keys explicitly rejected
    await assertFails(
      setDoc(doc(db, "users", OWNER_UID, "meetings", "meet-file"), {
        schemaVersion: 2,
        title: "Upload Attempt",
        categoryId: "office",
        groupName: "",
        date: "2027-01-02",
        startTime: null,
        endTime: null,
        location: "",
        attendees: [],
        agenda: "",
        minutes: "",
        decisions: [],
        actionItems: [],
        tags: [],
        projectId: null,
        goalId: null,
        calendarEventId: null,
        fileUrl: "https://example.com/file.pdf",
        archived: false,
        archivedAt: null,
        createdAt: "2027-01-02T12:00:00.000Z",
        updatedAt: "2027-01-02T12:00:00.000Z",
      })
    );

    // Stranger denied read and delete; owner allowed real delete
    await assertFails(getDoc(doc(strangerDb(), "users", OWNER_UID, "meetings", "meet-1")));
    await assertFails(deleteDoc(doc(strangerDb(), "users", OWNER_UID, "meetings", "meet-1")));
    await assertSucceeds(deleteDoc(mRef));
  });
});
