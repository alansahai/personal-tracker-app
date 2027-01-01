import { NextRequest, NextResponse } from "next/server";
import {
  resolvePublicOrigin,
  syncGoogleCalendarForUser,
  verifyFirebaseOwnerRequest,
} from "@/lib/gcal-server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const { uid } = await verifyFirebaseOwnerRequest(req);
    const body = (await req.json().catch(() => ({}))) as { origin?: string };
    const origin = resolvePublicOrigin(req, body.origin);
    const summary = await syncGoogleCalendarForUser(uid, origin);
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Calendar sync failed.";
    const status = message.toLowerCase().includes("forbidden")
      ? 403
      : message.toLowerCase().includes("not connected")
      ? 400
      : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
