import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const ALLOWED_EMAIL = "alansahai123@gmail.com";

export function base64Url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

export function findServiceAccountFile(cwd = process.cwd()) {
  const keysDir = path.resolve(cwd, "keys");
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

export async function getAccessToken(sa, scope) {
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

export function decodeFirestoreValue(val) {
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

export function encodeFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    return Number.isInteger(val)
      ? { integerValue: String(val) }
      : { doubleValue: val };
  }
  if (typeof val === "string") return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(encodeFirestoreValue) } };
  }
  if (typeof val === "object") {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = encodeFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function encodeDocumentFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = encodeFirestoreValue(v);
  }
  return fields;
}

export function decodeDocument(doc) {
  const id = doc.name.split("/").pop();
  const data = {};
  for (const [k, v] of Object.entries(doc.fields || {})) {
    data[k] = decodeFirestoreValue(v);
  }
  return { id, ...data };
}

/**
 * Lists and decodes EVERY document across all pages (`nextPageToken`) of a Firestore collection.
 */
export async function listAllDocs(
  baseUrl,
  collectionPath,
  token,
  fetchImpl = fetch,
  pageSize = 500
) {
  const docs = [];
  let pageToken = "";
  do {
    const url = new URL(`${baseUrl}/${collectionPath}`);
    url.searchParams.set("pageSize", String(pageSize));
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const res = await fetchImpl(url, { method: "GET", headers });
    if (res.status === 404) return [];
    if (!res.ok) {
      throw new Error(
        `Failed reading ${collectionPath} (${res.status}): ${await res.text()}`
      );
    }
    const json = await res.json();
    for (const d of json.documents || []) {
      docs.push(decodeDocument(d));
    }
    pageToken = json.nextPageToken || "";
  } while (pageToken);
  return docs;
}
