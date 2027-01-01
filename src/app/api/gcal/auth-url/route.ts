import { NextRequest, NextResponse } from "next/server";
import {
  buildGoogleCalendarAuthUrl,
  resolvePublicOrigin,
  signOAuthState,
  verifyFirebaseOwnerRequest,
} from "@/lib/gcal-server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const { uid } = await verifyFirebaseOwnerRequest(req);
    const body = (await req.json().catch(() => ({}))) as { origin?: string };
    const origin = resolvePublicOrigin(req, body.origin);
    const redirectUri = `${origin}/api/gcal/callback`;
    const state = signOAuthState(uid, origin);
    const url = buildGoogleCalendarAuthUrl(redirectUri, state);
    return NextResponse.json({ url });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not initialize Calendar OAuth.";
    const status = message.toLowerCase().includes("forbidden")
      ? 403
      : message.toLowerCase().includes("missing google_oauth")
      ? 503
      : 401;
    return NextResponse.json({ error: message }, { status });
  }
}
