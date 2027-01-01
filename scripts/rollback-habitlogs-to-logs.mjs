#!/usr/bin/env node
/**
 * Rollback helper: copies V2 `habitLogs/{YYYY-MM-DD}__{habitId}` back into
 * legacy V1 `logs/{YYYY-MM-DD}.entries[habitId]`.
 *
 * SAFETY:
 * - NEVER deletes or modifies `habitLogs/`.
 * - Merges cleanly with existing `logs/` entries so post-cutover logs are preserved.
 * - Uses REST API (Firestore Emulator when FIRESTORE_EMULATOR_HOST is set, or Admin token via ./keys/).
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

export async function copyHabitLogsBackToLegacyLogs({
  firestoreBase,
  uid,
  token,
  fetchImpl = fetch,
}) {
  const [habitLogs, existingLegacyLogs] = await Promise.all([
    listAllDocs(firestoreBase, `users/${uid}/habitLogs`, token, fetchImpl),
    listAllDocs(firestoreBase, `users/${uid}/logs`, token, fetchImpl),
  ]);

  const legacyByDate = new Map();
  for (const docItem of existingLegacyLogs) {
    const dateKey = docItem.date || docItem.id;
    legacyByDate.set(dateKey, {
      date: dateKey,
      entries: { ...(docItem.entries || {}) },
      updatedAt: docItem.updatedAt || new Date().toISOString(),
    });
  }

  let copiedEntries = 0;
  const touchedDates = new Set();

  for (const log of habitLogs) {
    const dateKey = log.date;
    const habitId = log.habitId;
    if (!dateKey || !habitId) continue;

    if (!legacyByDate.has(dateKey)) {
      legacyByDate.set(dateKey, {
        date: dateKey,
        entries: {},
        updatedAt: log.updatedAt || new Date().toISOString(),
      });
    }

    const dayDoc = legacyByDate.get(dateKey);
    const minSnap = Math.max(1, Number(log.minTargetSnapshot) || 1);
    const numericValue = Math.max(0, Number(log.value) || 0);
    const derivedCompleted = numericValue >= minSnap;

    dayDoc.entries[habitId] = {
      completed: derivedCompleted,
      value: numericValue,
      note: log.note || "",
      updatedAt: log.updatedAt || new Date().toISOString(),
    };
    if (!dayDoc.updatedAt || (log.updatedAt && log.updatedAt > dayDoc.updatedAt)) {
      dayDoc.updatedAt = log.updatedAt;
    }
    touchedDates.add(dateKey);
    copiedEntries++;
  }

  for (const dateKey of touchedDates) {
    const dayDoc = legacyByDate.get(dateKey);
    const headers = {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    const res = await fetchImpl(`${firestoreBase}/users/${uid}/logs/${dateKey}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        fields: encodeDocumentFields(dayDoc),
      }),
    });
    if (!res.ok) {
      throw new Error(
        `Failed writing rollback logs/${dateKey} (${res.status}): ${await res.text()}`
      );
    }
  }

  return {
    habitLogsRead: habitLogs.length,
    copiedEntries,
    datesUpdated: touchedDates.size,
  };
}

async function runCli() {
  const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;
  const uidArg = process.argv.find((a) => a.startsWith("--uid="));
  let projectId = "alan-personal-tracker";
  let token = "owner";
  let uid = uidArg ? uidArg.slice("--uid=".length) : "";

  if (!emulatorHost) {
    const saPath = findServiceAccountFile();
    const sa = JSON.parse(fs.readFileSync(saPath, "utf8"));
    projectId = sa.project_id;
    token = await getAccessToken(
      sa,
      "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit"
    );

    if (!uid) {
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
      const json = await lookupRes.json();
      uid = json.users?.[0]?.localId || "";
    }
  } else if (!uid) {
    throw new Error("When using FIRESTORE_EMULATOR_HOST, pass --uid=<userId>.");
  }

  if (!uid) throw new Error("Unable to resolve UID.");

  const firestoreBase = emulatorHost
    ? `http://${emulatorHost}/v1/projects/${projectId}/databases/(default)/documents`
    : `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;

  const result = await copyHabitLogsBackToLegacyLogs({
    firestoreBase,
    uid,
    token,
  });

  console.log("Rollback copy complete (habitLogs/ kept untouched):", result);
}

const isDirectRun =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop());

if (isDirectRun) {
  runCli().catch((err) => {
    console.error("Rollback failed:", err.message || err);
    process.exit(1);
  });
}
void decodeDocument;
