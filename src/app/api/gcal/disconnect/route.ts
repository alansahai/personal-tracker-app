import { NextRequest, NextResponse } from "next/server";
import {
  disconnectGoogleCalendarForUser,
  verifyFirebaseOwnerRequest,
} from "@/lib/gcal-server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const { uid } = await verifyFirebaseOwnerRequest(req);
    await disconnectGoogleCalendarForUser(uid);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to disconnect Google Calendar.";
    const status = message.toLowerCase().includes("forbidden") ? 403 : 401;
    return NextResponse.json({ error: message }, { status });
  }
}
