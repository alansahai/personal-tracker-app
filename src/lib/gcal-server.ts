import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import {
  DEFAULT_CALENDAR_TIMEZONE,
  GOOGLE_CONTACTS_BIRTHDAYS_CALENDAR_ID,
  GOOGLE_INDIA_HOLIDAYS_CALENDAR_ID,
  RawGoogleCalendarEvent,
  buildCalendarEventDocId,
  createDefaultGoogleCalendarStatus,
  isBirthdayGoogleCalendar,
  isHolidayGoogleCalendar,
  normalizeGoogleCalendarEvent,
} from "./calendar-events";
import {
  addCalendarDays,
  isValidDateKey,
  toDateKeyInTimeZone,
} from "./dates";
import {
  CURRENT_SCHEMA_VERSION,
  CalendarEvent,
  GoogleCalendarStatus,
  PlannerTask,
  TaskRecurrence,
} from "@/types/tracker";

export const ALLOWED_EMAIL = "alansahai123@gmail.com";

interface ServiceAccountJson {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

interface GoogleCalendarListItem {
  id: string;
  summary?: string;
  primary?: boolean;
  selected?: boolean;
  timeZone?: string;
  accessRole?: string;
}

export interface WatchChannelState {
  channelId: string;
  channelToken: string;
  resourceId: string;
  calendarId: string;
  expirationMs: number;
}

interface PrivateIntegrationDoc {
  email: string;
  refreshToken: string;
  accessToken: string;
  accessTokenExpiresAtMs: number;
  hasWriteScope?: boolean;
  publicOrigin?: string;
  watchChannels?: WatchChannelState[];
  connectedAt: string;
  updatedAt: string;
}

type FirestoreJsonValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { arrayValue: { values?: FirestoreJsonValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreJsonValue> } };

// ── Env & Service Account Helpers ───────────────────────────────────────────

export function isEmulatorMode(): boolean {
  return (
    process.env.NEXT_PUBLIC_USE_EMULATOR === "true" ||
    Boolean(process.env.FIRESTORE_EMULATOR_HOST) ||
    Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST)
  );
}

export function getFirebaseProjectId(): string {
  if (isEmulatorMode()) {
    return (
      process.env.FIREBASE_PROJECT_ID ||
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
      "demo-personal-tracker"
    );
  }
  const sa = tryLoadServiceAccount();
  return (
    sa?.project_id ||
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    "alan-personal-tracker"
  );
}

export function getOAuthConfig(): { clientId: string; clientSecret: string } {
  const clientId = (process.env.GOOGLE_OAUTH_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GOOGLE_OAUTH_CLIENT_SECRET || "").trim();
  if (!clientId || !clientSecret) {
    throw new Error(
      "Missing GOOGLE_OAUTH_CLIENT_ID or GOOGLE_OAUTH_CLIENT_SECRET on the server."
    );
  }
  return { clientId, clientSecret };
}

function tryLoadServiceAccount(): ServiceAccountJson | null {
  if (isEmulatorMode()) {
    return null;
  }
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (rawJson) {
    const parsed = JSON.parse(rawJson) as Partial<ServiceAccountJson>;
    if (parsed.client_email && parsed.private_key && parsed.project_id) {
      return {
        project_id: parsed.project_id,
        client_email: parsed.client_email,
        private_key: parsed.private_key.replace(/\\n/g, "\n"),
        token_uri: parsed.token_uri || "https://oauth2.googleapis.com/token",
      };
    }
  }

  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || "").trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "").trim();
  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    ""
  ).trim();
  if (clientEmail && privateKey && projectId) {
    return {
      project_id: projectId,
      client_email: clientEmail,
      private_key: privateKey.replace(/\\n/g, "\n"),
      token_uri: "https://oauth2.googleapis.com/token",
    };
  }

  // Local development fallback (`keys/*adminsdk*.json`, never committed)
  try {
    const keysDir = path.resolve(process.cwd(), "keys");
    if (fs.existsSync(keysDir)) {
      const files = fs
        .readdirSync(keysDir)
        .filter((f) => f.includes("adminsdk") && f.endsWith(".json"));
      if (files.length > 0) {
        const parsed = JSON.parse(
          fs.readFileSync(path.join(keysDir, files[0]), "utf8")
        ) as Partial<ServiceAccountJson>;
        if (parsed.client_email && parsed.private_key && parsed.project_id) {
          return {
            project_id: parsed.project_id,
            client_email: parsed.client_email,
            private_key: parsed.private_key,
            token_uri:
              parsed.token_uri || "https://oauth2.googleapis.com/token",
          };
        }
      }
    }
  } catch {
    // Ignore local filesystem read failure in constrained runtimes
  }

  return null;
}

function base64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment + "=".repeat((4 - (segment.length % 4)) % 4);
  const str = Buffer.from(
    padded.replace(/-/g, "+").replace(/_/g, "/"),
    "base64"
  ).toString("utf8");
  return JSON.parse(str) as T;
}

let cachedServiceToken: { token: string; expiresAtMs: number } | null = null;

async function getServiceAccountAccessToken(): Promise<string> {
  if (isEmulatorMode()) {
    return "owner";
  }
  if (cachedServiceToken && Date.now() < cachedServiceToken.expiresAtMs - 60_000) {
    return cachedServiceToken.token;
  }
  const sa = tryLoadServiceAccount();
  if (!sa) {
    throw new Error(
      "Missing FIREBASE_SERVICE_ACCOUNT_JSON on the server (required for real-time Google Calendar persistence)."
    );
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/datastore",
      aud: sa.token_uri || "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  const assertion = `${unsigned}.${base64Url(signer.sign(sa.private_key))}`;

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
    throw new Error(
      `Service account token exchange failed (${res.status}).`
    );
  }
  const json = (await res.json()) as {
    access_token: string;
    expires_in?: number;
  };
  cachedServiceToken = {
    token: json.access_token,
    expiresAtMs: Date.now() + (json.expires_in || 3600) * 1000,
  };
  return cachedServiceToken.token;
}

// ── Firebase ID Token Verification ──────────────────────────────────────────

let cachedFirebaseCerts: {
  certs: Record<string, string>;
  expiresAtMs: number;
} | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (cachedFirebaseCerts && Date.now() < cachedFirebaseCerts.expiresAtMs) {
    return cachedFirebaseCerts.certs;
  }
  const res = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"
  );
  if (!res.ok) {
    throw new Error("Unable to fetch Firebase public signing certificates.");
  }
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600_000;
  const certs = (await res.json()) as Record<string, string>;
  cachedFirebaseCerts = {
    certs,
    expiresAtMs: Date.now() + Math.max(60_000, ttlMs),
  };
  return certs;
}

export async function verifyFirebaseOwnerRequest(
  req: NextRequest
): Promise<{ uid: string; email: string }> {
  const authHeader = req.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) {
    throw new Error("Missing Bearer authentication token.");
  }
  const token = match[1].trim();
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed authentication token.");
  }

  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(parts[0]);
  const claims = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    user_id?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  }>(parts[1]);

  const nowSec = Math.floor(Date.now() / 1000);
  const projectId = getFirebaseProjectId();
  const uid = claims.sub || claims.user_id || "";

  if (isEmulatorMode() && header.alg === "none") {
    if (!uid) throw new Error("Missing user ID in emulator token.");
    if ((claims.email || "").toLowerCase() !== ALLOWED_EMAIL) {
      throw new Error(`Forbidden: only ${ALLOWED_EMAIL} is authorized.`);
    }
    if (claims.email_verified !== true) {
      throw new Error("Email must be verified.");
    }
    if (typeof claims.exp === "number" && claims.exp <= nowSec) {
      throw new Error("Authentication token expired.");
    }
    return { uid, email: claims.email! };
  }

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Invalid Firebase token algorithm.");
  }
  const certs = await getFirebasePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error("Unknown Firebase token signing key.");
  }

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${parts[0]}.${parts[1]}`);
  const sigBytes = Buffer.from(
    parts[2].replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (parts[2].length % 4)) % 4),
    "base64"
  );
  if (!verifier.verify(cert, sigBytes)) {
    throw new Error("Invalid Firebase token signature.");
  }

  if (claims.aud !== projectId) {
    throw new Error("Token audience mismatch.");
  }
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error("Token issuer mismatch.");
  }
  if (!uid || typeof claims.exp !== "number" || claims.exp <= nowSec) {
    throw new Error("Authentication token expired or missing subject.");
  }
  if (typeof claims.iat === "number" && claims.iat > nowSec + 120) {
    throw new Error("Token issued in the future.");
  }
  if (
    (claims.email || "").toLowerCase() !== ALLOWED_EMAIL ||
    claims.email_verified !== true
  ) {
    throw new Error(`Forbidden: only verified ${ALLOWED_EMAIL} is authorized.`);
  }

  return { uid, email: claims.email! };
}

// ── OAuth State HMAC ────────────────────────────────────────────────────────

function getStateSecret(): Buffer {
  const material =
    process.env.GOOGLE_OAUTH_CLIENT_SECRET ||
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
    tryLoadServiceAccount()?.private_key ||
    (isEmulatorMode() ? "demo-personal-tracker-emulator-state-secret" : "");
  if (!material) {
    throw new Error("Server OAuth secret is not configured.");
  }
  return crypto.createHash("sha256").update(material).digest();
}

export function signOAuthState(uid: string, origin: string): string {
  const payload = base64Url(
    JSON.stringify({
      uid,
      origin,
      nonce: crypto.randomBytes(16).toString("hex"),
      exp: Date.now() + 15 * 60 * 1000,
    })
  );
  const sig = base64Url(
    crypto.createHmac("sha256", getStateSecret()).update(payload).digest()
  );
  return `${payload}.${sig}`;
}

export function verifyOAuthState(
  state: string
): { uid: string; origin: string } {
  const parts = state.split(".");
  if (parts.length !== 2) {
    throw new Error("Malformed OAuth state parameter.");
  }
  const [payload, sig] = parts;
  const expected = base64Url(
    crypto.createHmac("sha256", getStateSecret()).update(payload).digest()
  );
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error("Invalid OAuth state signature.");
  }
  const decoded = decodeBase64UrlJson<{
    uid?: string;
    origin?: string;
    exp?: number;
  }>(payload);
  if (
    !decoded.uid ||
    !decoded.origin ||
    !decoded.exp ||
    decoded.exp < Date.now()
  ) {
    throw new Error("OAuth state expired. Please retry Connect Google Calendar.");
  }
  return { uid: decoded.uid, origin: decoded.origin };
}

export function resolvePublicOrigin(req: NextRequest, requestedOrigin?: string): string {
  const fallback = req.nextUrl.origin;
  if (!requestedOrigin) return fallback;
  try {
    const parsed = new URL(requestedOrigin);
    if (
      parsed.origin === fallback ||
      parsed.hostname === "alan-personal-tracker-app.vercel.app" ||
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1"
    ) {
      return parsed.origin;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

// ── Firestore REST Helpers (Live + Emulator) ────────────────────────────────

function getFirestoreBaseUrl(): string {
  const projectId = getFirebaseProjectId();
  const emuHost =
    process.env.FIRESTORE_EMULATOR_HOST ||
    (process.env.NEXT_PUBLIC_USE_EMULATOR === "true" ? "127.0.0.1:8080" : "");
  if (emuHost) {
    const cleanHost = emuHost.replace(/^https?:\/\//, "");
    return `http://${cleanHost}/v1/projects/${projectId}/databases/(default)/documents`;
  }
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
}

function getFirestoreDocumentPrefix(): string {
  const projectId = getFirebaseProjectId();
  return `projects/${projectId}/databases/(default)/documents`;
}

function encodeFsValue(val: unknown): FirestoreJsonValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    return Number.isInteger(val)
      ? { integerValue: String(val) }
      : { doubleValue: val };
  }
  if (typeof val === "string") return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(encodeFsValue) } };
  }
  if (typeof val === "object") {
    const fields: Record<string, FirestoreJsonValue> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = encodeFsValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function encodeFsFields(
  obj: Record<string, unknown>
): Record<string, FirestoreJsonValue> {
  const fields: Record<string, FirestoreJsonValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = encodeFsValue(v);
  }
  return fields;
}

function decodeFsValue(val: Record<string, unknown>): unknown {
  if (!val || typeof val !== "object") return null;
  if ("nullValue" in val) return null;
  if ("booleanValue" in val) return val.booleanValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("stringValue" in val) return val.stringValue;
  if ("timestampValue" in val) return val.timestampValue;
  if ("arrayValue" in val) {
    const arr = val.arrayValue as { values?: Record<string, unknown>[] };
    return (arr.values || []).map(decodeFsValue);
  }
  if ("mapValue" in val) {
    const out: Record<string, unknown> = {};
    const fields =
      (val.mapValue as { fields?: Record<string, Record<string, unknown>> })
        .fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFsValue(v);
    }
    return out;
  }
  return null;
}

function decodeFsDoc<T extends object>(doc: {
  name: string;
  fields?: Record<string, Record<string, unknown>>;
}): { id: string } & T {
  const id = doc.name.split("/").pop() || "";
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields || {})) {
    out[k] = decodeFsValue(v);
  }
  return { id, ...(out as T) };
}

async function fsGetDoc<T extends object>(
  relPath: string
): Promise<({ id: string } & T) | null> {
  const token = await getServiceAccountAccessToken();
  const res = await fetch(`${getFirestoreBaseUrl()}/${relPath}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Firestore read failed (${res.status}): ${await res.text()}`);
  }
  const raw = (await res.json()) as {
    name: string;
    fields?: Record<string, Record<string, unknown>>;
  };
  return decodeFsDoc<T>(raw);
}

async function fsSetDoc(
  relPath: string,
  data: Record<string, unknown>
): Promise<void> {
  const token = await getServiceAccountAccessToken();
  const res = await fetch(`${getFirestoreBaseUrl()}/${relPath}`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ fields: encodeFsFields(data) }),
  });
  if (!res.ok) {
    throw new Error(`Firestore write failed (${res.status}): ${await res.text()}`);
  }
}

async function fsDeleteDoc(relPath: string): Promise<void> {
  const token = await getServiceAccountAccessToken();
  const res = await fetch(`${getFirestoreBaseUrl()}/${relPath}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return;
  if (!res.ok) {
    throw new Error(
      `Firestore delete failed (${res.status}): ${await res.text()}`
    );
  }
}

async function fsListDocs<T extends object>(
  collectionRelPath: string
): Promise<Array<{ id: string } & T>> {
  const token = await getServiceAccountAccessToken();
  const results: Array<{ id: string } & T> = [];
  let pageToken = "";
  do {
    const url = new URL(`${getFirestoreBaseUrl()}/${collectionRelPath}`);
    url.searchParams.set("pageSize", "500");
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const res = await fetch(url.toString(), {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 404) return [];
    if (!res.ok) {
      throw new Error(
        `Firestore list failed (${res.status}): ${await res.text()}`
      );
    }
    const json = (await res.json()) as {
      documents?: Array<{
        name: string;
        fields?: Record<string, Record<string, unknown>>;
      }>;
      nextPageToken?: string;
    };
    for (const d of json.documents || []) {
      results.push(decodeFsDoc<T>(d));
    }
    pageToken = json.nextPageToken || "";
  } while (pageToken);

  return results;
}

async function fsCommitWrites(
  writes: Array<
    | { type: "set"; relPath: string; data: Record<string, unknown> }
    | { type: "delete"; relPath: string }
  >
): Promise<void> {
  if (writes.length === 0) return;
  const token = await getServiceAccountAccessToken();
  const baseUrl = getFirestoreBaseUrl();
  const docPrefix = getFirestoreDocumentPrefix();
  const BATCH = 350;

  for (let i = 0; i < writes.length; i += BATCH) {
    const slice = writes.slice(i, i + BATCH);
    const payload = {
      writes: slice.map((w) =>
        w.type === "set"
          ? {
              update: {
                name: `${docPrefix}/${w.relPath}`,
                fields: encodeFsFields(w.data),
              },
            }
          : {
              delete: `${docPrefix}/${w.relPath}`,
            }
      ),
    };
    const res = await fetch(`${baseUrl}:commit`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(
        `Firestore batch commit failed (${res.status}): ${await res.text()}`
      );
    }
  }
}

// ── Google OAuth Token Exchange & Refresh ───────────────────────────────────

export function buildGoogleCalendarAuthUrl(
  redirectUri: string,
  state: string
): string {
  const { clientId } = getOAuthConfig();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set(
    "scope",
    "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly openid email"
  );
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("login_hint", ALLOWED_EMAIL);
  url.searchParams.set("state", state);
  return url.toString();
}

export async function handleOAuthCallbackAndConnect(
  code: string,
  state: string
): Promise<{ uid: string; origin: string }> {
  const { uid, origin } = verifyOAuthState(state);
  const { clientId, clientSecret } = getOAuthConfig();
  const redirectUri = `${origin}/api/gcal/callback`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(
      `Google OAuth token exchange failed (${tokenRes.status}).`
    );
  }
  const tokenJson = (await tokenRes.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
  };

  // Verify the connected Google account matches ALLOWED_EMAIL
  const userInfoRes = await fetch(
    "https://www.googleapis.com/oauth2/v2/userinfo",
    {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    }
  );
  if (!userInfoRes.ok) {
    throw new Error("Could not verify connected Google account email.");
  }
  const userInfo = (await userInfoRes.json()) as {
    email?: string;
    verified_email?: boolean;
  };
  if (
    (userInfo.email || "").toLowerCase() !== ALLOWED_EMAIL ||
    userInfo.verified_email !== true
  ) {
    throw new Error(
      `Connected Google account must be verified ${ALLOWED_EMAIL}.`
    );
  }

  const existing = await fsGetDoc<PrivateIntegrationDoc>(
    `users/${uid}/privateIntegrations/googleCalendar`
  );
  const refreshToken = tokenJson.refresh_token || existing?.refreshToken || "";
  if (!refreshToken) {
    throw new Error(
      "Google did not issue a refresh token. Please remove app access in your Google Account permissions and reconnect."
    );
  }

  const grantedScopes = (tokenJson.scope || "").split(/\s+/).filter(Boolean);
  const hasWriteScope =
    grantedScopes.length > 0
      ? grantedScopes.includes("https://www.googleapis.com/auth/calendar.events") ||
        grantedScopes.includes("https://www.googleapis.com/auth/calendar")
      : Boolean(existing?.hasWriteScope);

  const nowIso = new Date().toISOString();
  await fsSetDoc(`users/${uid}/privateIntegrations/googleCalendar`, {
    email: ALLOWED_EMAIL,
    refreshToken,
    accessToken: tokenJson.access_token,
    accessTokenExpiresAtMs:
      Date.now() + (tokenJson.expires_in || 3600) * 1000,
    hasWriteScope,
    publicOrigin: origin,
    watchChannels: existing?.watchChannels || [],
    connectedAt: existing?.connectedAt || nowIso,
    updatedAt: nowIso,
  });

  await fsSetDoc(`serverGcalUsers/${uid}`, {
    uid,
    email: ALLOWED_EMAIL,
    publicOrigin: origin,
    updatedAt: nowIso,
  });

  await syncGoogleCalendarForUser(uid, origin);
  return { uid, origin };
}

async function getValidAccessToken(
  uid: string,
  integration: PrivateIntegrationDoc
): Promise<{ accessToken: string; updatedIntegration: PrivateIntegrationDoc }> {
  if (
    integration.accessToken &&
    Date.now() < integration.accessTokenExpiresAtMs - 120_000
  ) {
    return { accessToken: integration.accessToken, updatedIntegration: integration };
  }
  const { clientId, clientSecret } = getOAuthConfig();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: integration.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    const errBody = await res.text();
    if (errBody.includes("invalid_grant")) {
      throw new Error(
        "Google Calendar authorization expired or revoked. Please reconnect in Settings."
      );
    }
    throw new Error(`Failed refreshing Google Calendar token (${res.status}).`);
  }
  const json = (await res.json()) as {
    access_token: string;
    expires_in?: number;
  };
  const next: PrivateIntegrationDoc = {
    ...integration,
    accessToken: json.access_token,
    accessTokenExpiresAtMs: Date.now() + (json.expires_in || 3600) * 1000,
    updatedAt: new Date().toISOString(),
  };
  await fsSetDoc(`users/${uid}/privateIntegrations/googleCalendar`, {
    ...next,
  });
  return { accessToken: json.access_token, updatedIntegration: next };
}

// ── Google Calendar Fetching & Push Watch Renewal ───────────────────────────

async function listRelevantCalendars(
  accessToken: string
): Promise<GoogleCalendarListItem[]> {
  const all: GoogleCalendarListItem[] = [];
  let pageToken = "";
  do {
    const url = new URL(
      "https://www.googleapis.com/calendar/v3/users/me/calendarList"
    );
    url.searchParams.set("maxResults", "250");
    url.searchParams.set("showHidden", "true");
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      throw new Error(
        `Failed listing Google Calendars (${res.status}): ${await res.text()}`
      );
    }
    const json = (await res.json()) as {
      items?: GoogleCalendarListItem[];
      nextPageToken?: string;
    };
    for (const c of json.items || []) {
      all.push(c);
    }
    pageToken = json.nextPageToken || "";
  } while (pageToken);

  const relevant = all.filter((c) => {
    if (c.primary) return true;
    if (isBirthdayGoogleCalendar(c.id, c.summary || "")) return true;
    if (isHolidayGoogleCalendar(c.id, c.summary || "")) return true;
    const sumLower = (c.summary || "").toLowerCase();
    if (
      sumLower.includes("gmail") ||
      sumLower.includes("ticket") ||
      sumLower.includes("travel") ||
      sumLower.includes("reservation")
    ) {
      return true;
    }
    return c.selected !== false;
  });

  // Explicitly ensure Google Contacts Birthdays calendar is included if present on account
  const hasBirthdays = relevant.some((c) =>
    isBirthdayGoogleCalendar(c.id, c.summary || "")
  );
  if (!hasBirthdays) {
    try {
      const bdayRes = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
          GOOGLE_CONTACTS_BIRTHDAYS_CALENDAR_ID
        )}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (bdayRes.ok) {
        const bdayCal = (await bdayRes.json()) as GoogleCalendarListItem;
        relevant.push({
          id: bdayCal.id || GOOGLE_CONTACTS_BIRTHDAYS_CALENDAR_ID,
          summary: bdayCal.summary || "Birthdays",
          timeZone: bdayCal.timeZone || DEFAULT_CALENDAR_TIMEZONE,
          selected: true,
        });
      }
    } catch {
      // Optional contacts birthday calendar not accessible
    }
  }

  // Explicitly include Google's India Holidays / Festivals calendar if no holiday calendar is subscribed yet
  const hasHolidays = relevant.some((c) =>
    isHolidayGoogleCalendar(c.id, c.summary || "")
  );
  if (!hasHolidays) {
    try {
      const holRes = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
          GOOGLE_INDIA_HOLIDAYS_CALENDAR_ID
        )}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (holRes.ok) {
        const holCal = (await holRes.json()) as GoogleCalendarListItem;
        relevant.push({
          id: holCal.id || GOOGLE_INDIA_HOLIDAYS_CALENDAR_ID,
          summary: holCal.summary || "Holidays in India",
          timeZone: holCal.timeZone || DEFAULT_CALENDAR_TIMEZONE,
          selected: true,
        });
      }
    } catch {
      // Optional public holiday calendar not accessible
    }
  }

  return relevant;
}

async function fetchCalendarEventsForWindow(
  accessToken: string,
  calendar: GoogleCalendarListItem,
  timeMinIso: string,
  timeMaxIso: string
): Promise<CalendarEvent[]> {
  const out: CalendarEvent[] = [];
  let pageToken = "";
  const nowIso = new Date().toISOString();

  do {
    const url = new URL(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
        calendar.id
      )}/events`
    );
    url.searchParams.set("singleEvents", "true");
    url.searchParams.set("showDeleted", "false");
    url.searchParams.set("timeMin", timeMinIso);
    url.searchParams.set("timeMax", timeMaxIso);
    url.searchParams.set("maxResults", "2500");
    if (pageToken) url.searchParams.set("pageToken", pageToken);

    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      // Do not fail entire sync if a read-only external/shared calendar temporarily errors
      if (res.status === 404 || res.status === 403) return out;
      throw new Error(
        `Failed fetching events for ${calendar.summary || calendar.id} (${res.status})`
      );
    }
    const json = (await res.json()) as {
      items?: RawGoogleCalendarEvent[];
      nextPageToken?: string;
    };
    for (const raw of json.items || []) {
      const normalized = normalizeGoogleCalendarEvent(
        raw,
        calendar.id,
        calendar.summary || (calendar.primary ? "Primary" : "Google Calendar"),
        calendar.timeZone || DEFAULT_CALENDAR_TIMEZONE,
        nowIso
      );
      if (normalized) out.push(normalized);
    }
    pageToken = json.nextPageToken || "";
  } while (pageToken);

  return out;
}

async function stopGoogleWatchChannel(
  accessToken: string,
  ch: WatchChannelState
): Promise<void> {
  try {
    await fetch("https://www.googleapis.com/calendar/v3/channels/stop", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: ch.channelId,
        resourceId: ch.resourceId,
      }),
    });
  } catch {
    // Best-effort cleanup
  }
  await fsDeleteDoc(`serverGcalChannels/${ch.channelId}`).catch(() => {});
}

async function ensureCalendarWatches(
  accessToken: string,
  uid: string,
  calendars: GoogleCalendarListItem[],
  existingChannels: WatchChannelState[],
  publicOrigin: string
): Promise<WatchChannelState[]> {
  if (!publicOrigin.startsWith("https://")) {
    // Google Calendar push notifications require an HTTPS webhook endpoint
    return existingChannels;
  }

  const webhookUrl = `${publicOrigin}/api/gcal/webhook`;
  const existingByCal = new Map(
    existingChannels.map((c) => [c.calendarId, c])
  );
  const nextChannels: WatchChannelState[] = [];
  const renewalMarginMs = 48 * 3600 * 1000;

  for (const cal of calendars) {
    // Google's generated Contacts/Birthdays & public Holiday calendars reject `events.watch`; syncs still run with primary webhooks + cron/open sync
    if (
      isBirthdayGoogleCalendar(cal.id, cal.summary || "") ||
      isHolidayGoogleCalendar(cal.id, cal.summary || "")
    ) {
      continue;
    }
    const current = existingByCal.get(cal.id);
    if (current && current.expirationMs - Date.now() > renewalMarginMs) {
      nextChannels.push(current);
      continue;
    }

    if (current) {
      await stopGoogleWatchChannel(accessToken, current);
    }

    const channelId = crypto.randomUUID();
    const channelToken = crypto.randomBytes(24).toString("hex");
    const provisionalExpMs = Date.now() + 7 * 24 * 3600 * 1000;

    // Register channel before calling watch so Google's synchronous `sync` ping finds it cleanly
    await fsSetDoc(`serverGcalChannels/${channelId}`, {
      uid,
      calendarId: cal.id,
      channelToken,
      resourceId: "",
      expirationMs: provisionalExpMs,
      publicOrigin,
      updatedAt: new Date().toISOString(),
    });

    try {
      const watchRes = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
          cal.id
        )}/events/watch`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            id: channelId,
            type: "web_hook",
            address: webhookUrl,
            token: channelToken,
            params: { ttl: "604800" },
          }),
        }
      );

      if (!watchRes.ok) {
        await fsDeleteDoc(`serverGcalChannels/${channelId}`).catch(() => {});
        continue;
      }

      const watchJson = (await watchRes.json()) as {
        resourceId?: string;
        expiration?: string;
      };
      const expirationMs = watchJson.expiration
        ? Number(watchJson.expiration)
        : provisionalExpMs;

      const chState: WatchChannelState = {
        channelId,
        channelToken,
        resourceId: watchJson.resourceId || "",
        calendarId: cal.id,
        expirationMs,
      };
      await fsSetDoc(`serverGcalChannels/${channelId}`, {
        uid,
        calendarId: cal.id,
        channelToken,
        resourceId: chState.resourceId,
        expirationMs,
        publicOrigin,
        updatedAt: new Date().toISOString(),
      });
      nextChannels.push(chState);
    } catch {
      await fsDeleteDoc(`serverGcalChannels/${channelId}`).catch(() => {});
    }
  }

  return nextChannels;
}

export async function syncGoogleCalendarForUser(
  uid: string,
  originOverride?: string
): Promise<{
  syncedCount: number;
  calendarCount: number;
  watchExpiresAt: string | null;
  webhookActive: boolean;
}> {
  const integration = await fsGetDoc<PrivateIntegrationDoc>(
    `users/${uid}/privateIntegrations/googleCalendar`
  );
  if (!integration || !integration.refreshToken) {
    if (isEmulatorMode()) {
      const meta = await fsGetDoc<GoogleCalendarStatus>(
        `users/${uid}/calendarMeta/googleCalendar`
      );
      if (meta?.connected) {
        const existingDocs = await fsListDocs<CalendarEvent>(
          `users/${uid}/calendarEvents`
        );
        const refreshedAt = new Date().toISOString();
        await fsSetDoc(`users/${uid}/calendarMeta/googleCalendar`, {
          schemaVersion: CURRENT_SCHEMA_VERSION,
          connected: true,
          canWrite: meta.canWrite !== false,
          email: meta.email || ALLOWED_EMAIL,
          lastSyncedAt: refreshedAt,
          lastSyncError: null,
          watchExpiresAt: meta.watchExpiresAt || null,
          calendarCount: meta.calendarCount || 1,
          webhookActive: Boolean(meta.webhookActive),
          updatedAt: refreshedAt,
        });
        return {
          syncedCount: existingDocs.length,
          calendarCount: meta.calendarCount || 1,
          watchExpiresAt: meta.watchExpiresAt || null,
          webhookActive: Boolean(meta.webhookActive),
        };
      }
    }
    throw new Error("Google Calendar is not connected yet.");
  }

  const nowIso = new Date().toISOString();
  const publicOrigin = originOverride || integration.publicOrigin || "";

  try {
    const { accessToken, updatedIntegration } = await getValidAccessToken(
      uid,
      integration
    );
    const calendars = await listRelevantCalendars(accessToken);

    const todayIst = toDateKeyInTimeZone(new Date(), DEFAULT_CALENDAR_TIMEZONE);
    const winStart = addCalendarDays(todayIst, -60);
    const winEnd = addCalendarDays(todayIst, 365);
    const timeMinIso = `${winStart}T00:00:00+05:30`;
    const timeMaxIso = `${winEnd}T23:59:59+05:30`;

    const fetchedLists = await Promise.all(
      calendars.map((cal) =>
        fetchCalendarEventsForWindow(accessToken, cal, timeMinIso, timeMaxIso)
      )
    );
    const mergedById = new Map<string, CalendarEvent>();
    for (const list of fetchedLists) {
      for (const ev of list) {
        mergedById.set(ev.id, ev);
      }
    }

    const existingDocs = await fsListDocs<CalendarEvent>(
      `users/${uid}/calendarEvents`
    );
    const writes: Array<
      | { type: "set"; relPath: string; data: Record<string, unknown> }
      | { type: "delete"; relPath: string }
    > = [];

    for (const [id, ev] of mergedById.entries()) {
      const { id: _ignored, ...rest } = ev;
      void _ignored;
      writes.push({
        type: "set",
        relPath: `users/${uid}/calendarEvents/${id}`,
        data: { ...rest },
      });
    }
    for (const existing of existingDocs) {
      if (!mergedById.has(existing.id)) {
        writes.push({
          type: "delete",
          relPath: `users/${uid}/calendarEvents/${existing.id}`,
        });
      }
    }

    await fsCommitWrites(writes);

    const nextChannels = await ensureCalendarWatches(
      accessToken,
      uid,
      calendars,
      updatedIntegration.watchChannels || [],
      publicOrigin
    );

    const minExp =
      nextChannels.length > 0
        ? Math.min(...nextChannels.map((c) => c.expirationMs))
        : null;
    const watchExpiresAt = minExp ? new Date(minExp).toISOString() : null;
    const webhookActive = nextChannels.length > 0;

    await fsSetDoc(`users/${uid}/privateIntegrations/googleCalendar`, {
      ...updatedIntegration,
      publicOrigin: publicOrigin || updatedIntegration.publicOrigin || "",
      watchChannels: nextChannels,
      updatedAt: nowIso,
    });

    const statusDoc: GoogleCalendarStatus = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      connected: true,
      canWrite: Boolean(updatedIntegration.hasWriteScope),
      email: updatedIntegration.email || ALLOWED_EMAIL,
      lastSyncedAt: nowIso,
      lastSyncError: null,
      watchExpiresAt,
      calendarCount: calendars.length,
      webhookActive,
      updatedAt: nowIso,
    };
    await fsSetDoc(`users/${uid}/calendarMeta/googleCalendar`, { ...statusDoc });

    return {
      syncedCount: mergedById.size,
      calendarCount: calendars.length,
      watchExpiresAt,
      webhookActive,
    };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message.slice(0, 290)
        : "Calendar sync failed.";
    const prevMeta = await fsGetDoc<GoogleCalendarStatus>(
      `users/${uid}/calendarMeta/googleCalendar`
    ).catch(() => null);
    await fsSetDoc(`users/${uid}/calendarMeta/googleCalendar`, {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      connected: !msg.toLowerCase().includes("revoked"),
      canWrite: Boolean(integration.hasWriteScope),
      email: integration.email || ALLOWED_EMAIL,
      lastSyncedAt: prevMeta?.lastSyncedAt || null,
      lastSyncError: msg,
      watchExpiresAt: prevMeta?.watchExpiresAt || null,
      calendarCount: prevMeta?.calendarCount || 0,
      webhookActive: Boolean(prevMeta?.webhookActive),
      updatedAt: nowIso,
    }).catch(() => {});
    throw err;
  }
}

export async function processWebhookNotification(
  channelId: string,
  channelToken: string,
  resourceState: string
): Promise<{ handled: boolean; state: string }> {
  const chDoc = await fsGetDoc<{
    uid: string;
    calendarId: string;
    channelToken: string;
    publicOrigin?: string;
  }>(`serverGcalChannels/${channelId}`);

  if (!chDoc || !chDoc.channelToken) {
    return { handled: false, state: "unknown-channel" };
  }
  const a = Buffer.from(channelToken);
  const b = Buffer.from(chDoc.channelToken);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { handled: false, state: "invalid-token" };
  }
  if (resourceState === "sync") {
    return { handled: true, state: "sync" };
  }

  await syncGoogleCalendarForUser(chDoc.uid, chDoc.publicOrigin);
  return { handled: true, state: resourceState };
}

export async function disconnectGoogleCalendarForUser(
  uid: string
): Promise<void> {
  const integration = await fsGetDoc<PrivateIntegrationDoc>(
    `users/${uid}/privateIntegrations/googleCalendar`
  );
  if (integration) {
    try {
      const { accessToken } = await getValidAccessToken(uid, integration);
      for (const ch of integration.watchChannels || []) {
        await stopGoogleWatchChannel(accessToken, ch);
      }
    } catch {
      for (const ch of integration.watchChannels || []) {
        await fsDeleteDoc(`serverGcalChannels/${ch.channelId}`).catch(
          () => {}
        );
      }
    }
  }

  const existingEvents = await fsListDocs<{ id: string }>(
    `users/${uid}/calendarEvents`
  );
  await fsCommitWrites(
    existingEvents.map((e) => ({
      type: "delete" as const,
      relPath: `users/${uid}/calendarEvents/${e.id}`,
    }))
  );

  await Promise.all([
    fsDeleteDoc(`users/${uid}/privateIntegrations/googleCalendar`),
    fsDeleteDoc(`serverGcalUsers/${uid}`),
    fsSetDoc(`users/${uid}/calendarMeta/googleCalendar`, {
      ...createDefaultGoogleCalendarStatus(),
    }),
  ]);
}

export async function runCronSyncAllUsers(): Promise<number> {
  const users = await fsListDocs<{ uid: string; publicOrigin?: string }>(
    "serverGcalUsers"
  );
  let count = 0;
  for (const u of users) {
    await syncGoogleCalendarForUser(u.uid, u.publicOrigin);
    count++;
  }
  return count;
}

// ── Two-Way Google Calendar Write Helpers (Events, Birthdays & Tasks) ───────

function taskRecurrenceToGoogleRrule(r?: TaskRecurrence): string[] | undefined {
  switch (r) {
    case "daily":
      return ["RRULE:FREQ=DAILY"];
    case "weekdays":
      return ["RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR"];
    case "weekly":
      return ["RRULE:FREQ=WEEKLY"];
    case "monthly":
      return ["RRULE:FREQ=MONTHLY"];
    default:
      return undefined;
  }
}

function buildIstIsoRange(
  dateKey: string,
  startHHMM: string,
  endHHMM?: string | null
): { startDateTime: string; endDateTime: string } {
  const [sh, sm] = startHHMM.split(":").map(Number);
  const startMin = sh * 60 + sm;
  let endDateKey = dateKey;
  let endTotalMin = startMin + 60;

  if (endHHMM && /^([01]\d|2[0-3]):[0-5]\d$/.test(endHHMM)) {
    const [eh, em] = endHHMM.split(":").map(Number);
    const parsedEnd = eh * 60 + em;
    if (parsedEnd > startMin) {
      endTotalMin = parsedEnd;
    } else {
      endTotalMin = startMin + 60;
    }
  }

  if (endTotalMin >= 1440) {
    endDateKey = addCalendarDays(dateKey, Math.floor(endTotalMin / 1440));
    endTotalMin = endTotalMin % 1440;
  }
  const ehOut = String(Math.floor(endTotalMin / 60)).padStart(2, "0");
  const emOut = String(endTotalMin % 60).padStart(2, "0");
  return {
    startDateTime: `${dateKey}T${startHHMM}:00+05:30`,
    endDateTime: `${endDateKey}T${ehOut}:${emOut}:00+05:30`,
  };
}

async function requireWritableIntegration(uid: string): Promise<{
  accessToken: string | null;
  emulatorLocalOnly: boolean;
}> {
  const integration = await fsGetDoc<PrivateIntegrationDoc>(
    `users/${uid}/privateIntegrations/googleCalendar`
  );
  if (!integration || !integration.refreshToken) {
    if (isEmulatorMode()) {
      const meta = await fsGetDoc<GoogleCalendarStatus>(
        `users/${uid}/calendarMeta/googleCalendar`
      );
      if (meta?.connected && meta.canWrite !== false) {
        return { accessToken: null, emulatorLocalOnly: true };
      }
    }
    throw new Error(
      "Google Calendar is not connected. Connect it in Settings first."
    );
  }
  if (!integration.hasWriteScope) {
    throw new Error(
      "Google Calendar write permission is not enabled yet. Click Reconnect Google Calendar in Settings once to grant event write access."
    );
  }
  const { accessToken } = await getValidAccessToken(uid, integration);
  return { accessToken, emulatorLocalOnly: false };
}

export interface DirectCalendarEventInput {
  kind: "event" | "birthday";
  title: string;
  date: string; // YYYY-MM-DD
  allDay?: boolean;
  startTime?: string | null;
  endTime?: string | null;
  location?: string;
  description?: string;
  reminderMinutesBefore?: number | null;
}

export async function createGoogleCalendarEventForUser(
  uid: string,
  input: DirectCalendarEventInput
): Promise<CalendarEvent> {
  const cleanTitle = (input.title || "").trim().slice(0, 160);
  if (!cleanTitle) {
    throw new Error("Title is required.");
  }
  if (!isValidDateKey(input.date)) {
    throw new Error("Valid YYYY-MM-DD date is required.");
  }

  const { accessToken, emulatorLocalOnly } =
    await requireWritableIntegration(uid);
  const nowIso = new Date().toISOString();
  const isBirthday = input.kind === "birthday";
  const summary =
    isBirthday && !cleanTitle.toLowerCase().includes("birthday")
      ? `${cleanTitle}'s Birthday`
      : cleanTitle;

  const isTimed =
    !isBirthday &&
    !input.allDay &&
    typeof input.startTime === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(input.startTime);

  const range = isTimed
    ? buildIstIsoRange(input.date, input.startTime!, input.endTime)
    : null;

  const reminderMins =
    typeof input.reminderMinutesBefore === "number" &&
    Number.isInteger(input.reminderMinutesBefore) &&
    input.reminderMinutesBefore >= 0 &&
    input.reminderMinutesBefore <= 40320
      ? input.reminderMinutesBefore
      : isBirthday
      ? 60
      : null;

  const body: Record<string, unknown> = {
    summary,
    description: (input.description || "").trim().slice(0, 2000),
    location: isBirthday ? "" : (input.location || "").trim().slice(0, 300),
    start: range
      ? { dateTime: range.startDateTime, timeZone: DEFAULT_CALENDAR_TIMEZONE }
      : { date: input.date },
    end: range
      ? { dateTime: range.endDateTime, timeZone: DEFAULT_CALENDAR_TIMEZONE }
      : { date: addCalendarDays(input.date, 1) },
    ...(isBirthday ? { recurrence: ["RRULE:FREQ=YEARLY"] } : {}),
    ...(reminderMins !== null
      ? {
          reminders: {
            useDefault: false,
            overrides: [{ method: "popup", minutes: reminderMins }],
          },
        }
      : {}),
    extendedProperties: {
      private: {
        trackerKind: isBirthday ? "birthday" : "event",
      },
    },
  };

  let rawCreated: RawGoogleCalendarEvent;
  if (emulatorLocalOnly || !accessToken) {
    rawCreated = {
      id: `emu_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 6)}`,
      status: "confirmed",
      summary,
      description: String(body.description || ""),
      location: String(body.location || ""),
      eventType: "default",
      updated: nowIso,
      reminders: body.reminders as RawGoogleCalendarEvent["reminders"],
      extendedProperties:
        body.extendedProperties as RawGoogleCalendarEvent["extendedProperties"],
      start: body.start as RawGoogleCalendarEvent["start"],
      end: body.end as RawGoogleCalendarEvent["end"],
    };
  } else {
    const res = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }
    );
    if (!res.ok) {
      throw new Error(
        `Google Calendar rejected event creation (${res.status}): ${await res.text()}`
      );
    }
    rawCreated = (await res.json()) as RawGoogleCalendarEvent;
  }

  const normalized = normalizeGoogleCalendarEvent(
    rawCreated,
    "primary",
    ALLOWED_EMAIL,
    DEFAULT_CALENDAR_TIMEZONE,
    nowIso
  );
  if (!normalized) {
    throw new Error("Created event could not be normalized.");
  }

  const { id: _ignored, ...rest } = normalized;
  void _ignored;
  await fsSetDoc(`users/${uid}/calendarEvents/${normalized.id}`, { ...rest });
  return normalized;
}

export async function syncPlannerTaskToGoogleCalendar(
  uid: string,
  action: "upsert" | "delete",
  task: Pick<
    PlannerTask,
    | "id"
    | "title"
    | "description"
    | "priority"
    | "tag"
    | "deadline"
    | "isReminder"
    | "reminderMinutesBefore"
    | "recurrence"
    | "completed"
    | "googleEventId"
    | "googleCalendarId"
  >
): Promise<{ googleEventId: string | null; googleCalendarId: string | null }> {
  const { accessToken, emulatorLocalOnly } =
    await requireWritableIntegration(uid);
  const calId = task.googleCalendarId || "primary";
  const nowIso = new Date().toISOString();

  if (action === "delete") {
    if (task.googleEventId) {
      if (accessToken && !emulatorLocalOnly) {
        const delRes = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
            calId
          )}/events/${encodeURIComponent(task.googleEventId)}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${accessToken}` },
          }
        );
        if (!delRes.ok && delRes.status !== 404 && delRes.status !== 410) {
          throw new Error(
            `Failed deleting Google Calendar task event (${delRes.status}).`
          );
        }
      }
      await fsDeleteDoc(
        `users/${uid}/calendarEvents/${buildCalendarEventDocId(
          calId,
          task.googleEventId
        )}`
      ).catch(() => {});
    }
    return { googleEventId: null, googleCalendarId: null };
  }

  const [datePart, timePart] = (task.deadline || "").split("T");
  const validDate = isValidDateKey(datePart)
    ? datePart
    : toDateKeyInTimeZone(new Date(), DEFAULT_CALENDAR_TIMEZONE);
  const hasTime =
    typeof timePart === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(timePart);
  const range = hasTime ? buildIstIsoRange(validDate, timePart, null) : null;
  const rrule = taskRecurrenceToGoogleRrule(task.recurrence);

  const summary = task.completed ? `[Done] ${task.title}` : task.title;
  const descParts = [
    task.description?.trim() || "",
    `Tag: ${task.tag} · Priority: ${task.priority.toUpperCase()} · Synced from Alan Tracker`,
  ].filter(Boolean);

  const reminderMins = task.isReminder ? task.reminderMinutesBefore ?? 30 : null;
  const eventPayload: Record<string, unknown> = {
    summary: summary.slice(0, 200),
    description: descParts.join("\n\n").slice(0, 2000),
    start: range
      ? { dateTime: range.startDateTime, timeZone: DEFAULT_CALENDAR_TIMEZONE }
      : { date: validDate },
    end: range
      ? { dateTime: range.endDateTime, timeZone: DEFAULT_CALENDAR_TIMEZONE }
      : { date: addCalendarDays(validDate, 1) },
    ...(rrule ? { recurrence: rrule } : {}),
    ...(reminderMins !== null
      ? {
          reminders: {
            useDefault: false,
            overrides: [{ method: "popup", minutes: reminderMins }],
          },
        }
      : {}),
    extendedProperties: {
      private: {
        trackerKind: "task",
        trackerTaskId: task.id,
      },
    },
  };

  let rawEvent: RawGoogleCalendarEvent | null = null;
  if (emulatorLocalOnly || !accessToken) {
    rawEvent = {
      id:
        task.googleEventId ||
        `emu_task_${task.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40)}`,
      status: "confirmed",
      summary: String(eventPayload.summary),
      description: String(eventPayload.description),
      eventType: "default",
      updated: nowIso,
      reminders: eventPayload.reminders as RawGoogleCalendarEvent["reminders"],
      extendedProperties:
        eventPayload.extendedProperties as RawGoogleCalendarEvent["extendedProperties"],
      start: eventPayload.start as RawGoogleCalendarEvent["start"],
      end: eventPayload.end as RawGoogleCalendarEvent["end"],
    };
  } else {
    if (task.googleEventId) {
      const patchRes = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
          calId
        )}/events/${encodeURIComponent(task.googleEventId)}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(eventPayload),
        }
      );
      if (patchRes.ok) {
        rawEvent = (await patchRes.json()) as RawGoogleCalendarEvent;
      } else if (patchRes.status !== 404 && patchRes.status !== 410) {
        throw new Error(
          `Failed updating Google Calendar event (${patchRes.status}).`
        );
      }
    }
    if (!rawEvent) {
      const insRes = await fetch(
        "https://www.googleapis.com/calendar/v3/calendars/primary/events",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(eventPayload),
        }
      );
      if (!insRes.ok) {
        throw new Error(
          `Failed creating Google Calendar task event (${insRes.status}): ${await insRes.text()}`
        );
      }
      rawEvent = (await insRes.json()) as RawGoogleCalendarEvent;
    }
  }

  const normalized = normalizeGoogleCalendarEvent(
    rawEvent,
    calId,
    ALLOWED_EMAIL,
    DEFAULT_CALENDAR_TIMEZONE,
    nowIso
  );
  if (normalized) {
    const { id: _ignored, ...rest } = normalized;
    void _ignored;
    await fsSetDoc(`users/${uid}/calendarEvents/${normalized.id}`, { ...rest });
  }

  return {
    googleEventId: rawEvent.id || task.googleEventId || null,
    googleCalendarId: calId,
  };
}
