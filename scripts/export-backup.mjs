#!/usr/bin/env node
/**
 * Read-only Firestore JSON backup script for Alan's Personal Tracker.
 * Pages through all documents across profile, habits, habitLogs, legacy logs, and tasks.
 * Performs strictly HTTP GET requests (no writes).
 */
import fs from "node:fs";
import path from "node:path";
import {
  ALLOWED_EMAIL,
  decodeDocument,
  findServiceAccountFile,
  getAccessToken,
  listAllDocs,
} from "./firestore-rest-helpers.mjs";

async function main() {
  const saPath = findServiceAccountFile();
  const sa = JSON.parse(fs.readFileSync(saPath, "utf8"));
  const projectId = sa.project_id;

  const token = await getAccessToken(
    sa,
    "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit"
  );

  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts:lookup`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: [ALLOWED_EMAIL] }),
    }
  );
  if (!lookupRes.ok) {
    throw new Error(
      `Account lookup failed (${lookupRes.status}): ${await lookupRes.text()}`
    );
  }
  const lookupJson = await lookupRes.json();
  const account = (lookupJson.users || [])[0];
  if (!account?.localId) {
    throw new Error(`No Firebase Auth account found for ${ALLOWED_EMAIL}.`);
  }

  const uid = account.localId;
  const firestoreBase = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;

  const profileRes = await fetch(`${firestoreBase}/users/${uid}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  let profile = null;
  if (profileRes.ok) {
    const raw = await profileRes.json();
    const { id: _ignored, ...rest } = decodeDocument(raw);
    void _ignored;
    profile = rest;
  } else if (profileRes.status !== 404) {
    throw new Error(
      `Profile read failed (${profileRes.status}): ${await profileRes.text()}`
    );
  }

  const [
    habits,
    habitLogs,
    logs,
    tasks,
    projects,
    expenses,
    expenseRecurrences,
    expenseSettingsDocs,
    achievements,
    meetings,
    meetingSettingsDocs,
    calendarEvents,
    restDays,
    yearSummaries,
    goals,
    weeklyReviews,
    dayNotes,
  ] = await Promise.all([
    listAllDocs(firestoreBase, `users/${uid}/habits`, token),
    listAllDocs(firestoreBase, `users/${uid}/habitLogs`, token),
    listAllDocs(firestoreBase, `users/${uid}/logs`, token),
    listAllDocs(firestoreBase, `users/${uid}/tasks`, token),
    listAllDocs(firestoreBase, `users/${uid}/projects`, token),
    listAllDocs(firestoreBase, `users/${uid}/expenses`, token),
    listAllDocs(firestoreBase, `users/${uid}/expenseRecurrences`, token),
    listAllDocs(firestoreBase, `users/${uid}/expenseSettings`, token),
    listAllDocs(firestoreBase, `users/${uid}/achievements`, token),
    listAllDocs(firestoreBase, `users/${uid}/meetings`, token),
    listAllDocs(firestoreBase, `users/${uid}/meetingSettings`, token),
    listAllDocs(firestoreBase, `users/${uid}/calendarEvents`, token),
    listAllDocs(firestoreBase, `users/${uid}/restDays`, token),
    listAllDocs(firestoreBase, `users/${uid}/yearSummaries`, token),
    listAllDocs(firestoreBase, `users/${uid}/goals`, token),
    listAllDocs(firestoreBase, `users/${uid}/weeklyReviews`, token),
    listAllDocs(firestoreBase, `users/${uid}/dayNotes`, token),
  ]);

  const expenseSettings = expenseSettingsDocs.find((d) => d.id === "config") || null;
  const meetingSettings = meetingSettingsDocs.find((d) => d.id === "config") || null;

  const payload = {
    exportedAt: new Date().toISOString(),
    schemaVersion: 2,
    projectId,
    uid,
    email: ALLOWED_EMAIL,
    profile,
    habits,
    habitLogs,
    logs,
    tasks,
    projects,
    expenses,
    expenseRecurrences,
    expenseSettings,
    achievements,
    meetings,
    meetingSettings,
    calendarEvents,
    restDays,
    yearSummaries,
    goals,
    weeklyReviews,
    dayNotes,
  };

  const outDir = path.resolve(process.cwd(), "backups");
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = path.join(outDir, `alan-tracker-backup-${stamp}.json`);
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), "utf8");

  console.log(`Backup saved: ${outPath}`);
  console.log(
    `Counts -> profile: ${profile ? 1 : 0}, habits: ${habits.length}, habitLogs: ${habitLogs.length}, legacyLogs: ${logs.length}, tasks: ${tasks.length}, projects: ${projects.length}, expenses: ${expenses.length}, expenseRecurrences: ${expenseRecurrences.length}, achievements: ${achievements.length}, meetings: ${meetings.length}, calendarEvents: ${calendarEvents.length}, restDays: ${restDays.length}, yearSummaries: ${yearSummaries.length}, goals: ${goals.length}, weeklyReviews: ${weeklyReviews.length}, dayNotes: ${dayNotes.length}`
  );
}

main().catch((err) => {
  console.error("Backup failed:", err.message || err);
  process.exit(1);
});
