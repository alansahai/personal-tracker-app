#!/usr/bin/env node
/**
 * Read-only Firestore JSON backup script for Alan's Personal Tracker.
 * Uses only Node.js built-ins + the local Firebase Admin SDK JSON in ./keys/.
 * Performs strictly HTTP GET requests against Firestore REST API (no writes).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const TARGET_EMAIL = "alansahai123@gmail.com";

function base64Url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function findServiceAccountFile() {
  const keysDir = path.resolve(process.cwd(), "keys");
  if (!fs.existsSync(keysDir)) {
    throw new Error("Missing ./keys directory.");
  }
  const files = fs
    .readdirSync(keysDir)
    .filter((f) => f.includes("adminsdk") && f.endsWith(".json"));
  if (files.length === 0) {
    throw new Error("No Firebase Admin SDK JSON found in ./keys/.");
  }
  return path.join(keysDir, files[0]);
}

async function getAccessToken(sa, scope) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope,
      aud: sa.token_uri || "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  const signature = base64Url(signer.sign(sa.private_key));
  const assertion = `${unsigned}.${signature}`;

  const res = await fetch(
    sa.token_uri || "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    }
  );
  if (!res.ok) {
    throw new Error(`Token request failed (${res.status}): ${await res.text()}`);
  }
  const json = await res.json();
  return json.access_token;
}

function decodeFirestoreValue(val) {
  if (!val || typeof val !== "object") return null;
  if ("nullValue" in val) return null;
  if ("booleanValue" in val) return val.booleanValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("stringValue" in val) return val.stringValue;
  if ("timestampValue" in val) return val.timestampValue;
  if ("arrayValue" in val) {
    return (val.arrayValue.values || []).map(decodeFirestoreValue);
  }
  if ("mapValue" in val) {
    const out = {};
    const fields = val.mapValue.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return val;
}

function decodeDocument(doc) {
  const id = doc.name.split("/").pop();
  const data = {};
  for (const [k, v] of Object.entries(doc.fields || {})) {
    data[k] = decodeFirestoreValue(v);
  }
  return { id, ...data };
}

async function listAllDocs(baseUrl, collectionPath, token) {
  const docs = [];
  let pageToken = "";
  do {
    const url = new URL(`${baseUrl}/${collectionPath}`);
    url.searchParams.set("pageSize", "500");
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const res = await fetch(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 404) return [];
    if (!res.ok) {
      throw new Error(`Failed reading ${collectionPath} (${res.status}): ${await res.text()}`);
    }
    const json = await res.json();
    for (const d of json.documents || []) {
      docs.push(decodeDocument(d));
    }
    pageToken = json.nextPageToken || "";
  } while (pageToken);
  return docs;
}

async function main() {
  const saPath = findServiceAccountFile();
  const sa = JSON.parse(fs.readFileSync(saPath, "utf8"));
  const projectId = sa.project_id;

  const token = await getAccessToken(
    sa,
    "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit"
  );

  // Lookup UID for TARGET_EMAIL via Identity Toolkit REST API (read-only)
  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/projects/${projectId}/accounts:lookup`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: [TARGET_EMAIL] }),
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
    throw new Error(`No Firebase Auth account found for ${TARGET_EMAIL}.`);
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

  const [habits, logs, tasks] = await Promise.all([
    listAllDocs(firestoreBase, `users/${uid}/habits`, token),
    listAllDocs(firestoreBase, `users/${uid}/logs`, token),
    listAllDocs(firestoreBase, `users/${uid}/tasks`, token),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    schemaVersion: 1,
    projectId,
    uid,
    email: TARGET_EMAIL,
    profile,
    habits,
    logs,
    tasks,
  };

  const outDir = path.resolve(process.cwd(), "backups");
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = path.join(outDir, `alan-tracker-backup-${stamp}.json`);
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), "utf8");

  console.log(`Backup saved: ${outPath}`);
  console.log(
    `Counts -> profile: ${profile ? 1 : 0}, habits: ${habits.length}, logs: ${logs.length}, tasks: ${tasks.length}`
  );
}

main().catch((err) => {
  console.error("Backup failed:", err.message || err);
  process.exit(1);
});
