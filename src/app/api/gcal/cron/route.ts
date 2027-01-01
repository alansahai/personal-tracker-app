import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  runCronSyncAllUsers,
  verifyFirebaseOwnerRequest,
} from "@/lib/gcal-server";

export const runtime = "nodejs";

function matchesCronSecret(req: NextRequest): boolean {
  const secret = (process.env.CRON_SECRET || "").trim();
  if (!secret) return false;
  const auth = (req.headers.get("authorization") || "").trim();
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(auth);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  try {
    if (!matchesCronSecret(req)) {
      await verifyFirebaseOwnerRequest(req);
    }
    const syncedUsers = await runCronSyncAllUsers();
    return NextResponse.json({ ok: true, syncedUsers });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unauthorized";
    return NextResponse.json({ error: message }, { status: 401 });
  }
}
