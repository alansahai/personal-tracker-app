#!/usr/bin/env node
/**
 * CLI V1 -> V2 Migration runner with mandatory dry-run preview.
 * Usage:
 *   node scripts/migrate-v1-to-v2.mjs            # Dry-run only (prints assumed startDates & target snapshots)
 *   node scripts/migrate-v1-to-v2.mjs --apply    # Applies migration idempotently (never deletes logs/)
 */
import fs from "node:fs";
import {
  ALLOWED_EMAIL,
  decodeDocument,
  encodeDocumentFields,
  findServiceAccountFile,
  getAccessToken,
  listAllDocs,
} from "./firestore-rest-helpers.mjs";

function isoToLocalKey(iso) {
  const d = new Date(iso || Date.now());
  if (Number.isNaN(d.getTime())) return isoToLocalKey(new Date().toISOString());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function main() {
  const apply = process.argv.includes("--apply");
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
  const lookupJson = await lookupRes.json();
  const uid = lookupJson.users?.[0]?.localId;
  if (!uid) throw new Error(`No Firebase Auth account for ${ALLOWED_EMAIL}`);

  const base = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  const profileRes = await fetch(`${base}/users/${uid}`, { headers });
  const profile = profileRes.ok ? decodeDocument(await profileRes.json()) : null;
  const [habits, legacyLogs, existingHabitLogs, tasks] = await Promise.all([
    listAllDocs(base, `users/${uid}/habits`, token),
    listAllDocs(base, `users/${uid}/logs`, token),
    listAllDocs(base, `users/${uid}/habitLogs`, token),
    listAllDocs(base, `users/${uid}/tasks`, token),
  ]);

  const existingV2Ids = new Set(existingHabitLogs.map((l) => l.id));
  const earliestByHabit = {};
  for (const day of legacyLogs) {
    const dk = day.date || day.id;
    for (const hId of Object.keys(day.entries || {})) {
      if (!earliestByHabit[hId] || dk < earliestByHabit[hId]) {
        earliestByHabit[hId] = dk;
      }
    }
  }

  console.log("=== MIGRATION DRY-RUN PREVIEW ===");
  const habitMap = {};
  const habitUpgrades = [];
  for (const h of habits) {
    const createdKey = isoToLocalKey(h.createdAt);
    const earliest = earliestByHabit[h.id];
    const startDate =
      h.startDate || (earliest && earliest < createdKey ? earliest : createdKey);
    const archivedAt =
      "archivedAt" in h
        ? h.archivedAt
        : h.archived
        ? isoToLocalKey(h.updatedAt || h.createdAt)
        : null;
    const minTarget = Math.max(1, Number(h.minTarget) || 1);
    const stretchTarget = Math.max(minTarget, Number(h.stretchTarget) || minTarget);

    habitMap[h.id] = { ...h, startDate, archivedAt, minTarget, stretchTarget };
    console.log(
      `[Habit] ${h.id} ("${h.title}") -> startDate=${startDate}, archivedAt=${archivedAt}, min=${minTarget}, stretch=${stretchTarget}`
    );
    if ((h.schemaVersion || 1) < 2 || !h.startDate || !("archivedAt" in h)) {
      habitUpgrades.push({
        id: h.id,
        fields: { ...h, schemaVersion: 2, startDate, archivedAt, minTarget, stretchTarget },
      });
    }
  }

  const logsToCreate = [];
  let skippedExisting = 0;
  for (const day of legacyLogs) {
    const dk = day.date || day.id;
    for (const [hId, entry] of Object.entries(day.entries || {})) {
      const docId = `${dk}__${hId}`;
      const h = habitMap[hId];
      const habitType = h?.type || "boolean";
      const minSnap = h ? h.minTarget : 1;
      const stretchSnap = h ? h.stretchTarget : 1;
      const val =
        habitType === "boolean"
          ? entry.completed
            ? Math.max(1, Number(entry.value) || 1)
            : 0
          : Math.max(0, Number(entry.value) || 0);

      if (existingV2Ids.has(docId)) {
        skippedExisting++;
        continue;
      }
      console.log(
        `[Log] ${docId} -> value=${val}, assumedMinSnapshot=${minSnap}, assumedStretchSnapshot=${stretchSnap} (${h ? "from current habit" : "fallback 1/1"})`
      );
      logsToCreate.push({
        docId,
        fields: {
          schemaVersion: 2,
          habitId: hId,
          date: dk,
          habitType,
          value: val,
          minTargetSnapshot: minSnap,
          stretchTargetSnapshot: stretchSnap,
          note: entry.note || "",
          updatedAt: entry.updatedAt || day.updatedAt || new Date().toISOString(),
        },
      });
    }
  }

  const taskUpgrades = [];
  for (const t of tasks) {
    const completedDate =
      t.completed && t.completedAt
        ? t.completedDate || isoToLocalKey(t.completedAt)
        : null;
    if ((t.schemaVersion || 1) < 2 || (t.completed && !t.completedDate)) {
      taskUpgrades.push({
        id: t.id,
        fields: { ...t, schemaVersion: 2, completedDate },
      });
    }
  }

  console.log(
    `Summary: habitsToUpgrade=${habitUpgrades.length}, logsToCreate=${logsToCreate.length}, logsSkippedExisting=${skippedExisting}, tasksToUpgrade=${taskUpgrades.length}`
  );

  if (!apply) {
    console.log("Dry-run complete. Re-run with --apply to write changes.");
    return;
  }

  if (profile && (profile.schemaVersion || 1) < 2) {
    const { id: _id, ...rest } = profile;
    void _id;
    await fetch(`${base}/users/${uid}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        fields: encodeDocumentFields({
          ...rest,
          schemaVersion: 2,
          lastMigratedAt: new Date().toISOString(),
        }),
      }),
    });
  }

  for (const h of habitUpgrades) {
    const { id: _id, ...rest } = h.fields;
    void _id;
    await fetch(`${base}/users/${uid}/habits/${h.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ fields: encodeDocumentFields(rest) }),
    });
  }

  for (const l of logsToCreate) {
    await fetch(`${base}/users/${uid}/habitLogs/${l.docId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ fields: encodeDocumentFields(l.fields) }),
    });
  }

  for (const t of taskUpgrades) {
    const { id: _id, ...rest } = t.fields;
    void _id;
    await fetch(`${base}/users/${uid}/tasks/${t.id}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ fields: encodeDocumentFields(rest) }),
    });
  }

  console.log("Migration applied successfully. Legacy logs/ left untouched.");
}

main().catch((err) => {
  console.error("Migration failed:", err.message || err);
  process.exit(1);
});
