import { NextRequest, NextResponse } from "next/server";
import { processWebhookNotification } from "@/lib/gcal-server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const channelId = req.headers.get("x-goog-channel-id") || "";
  const channelToken = req.headers.get("x-goog-channel-token") || "";
  const resourceState = req.headers.get("x-goog-resource-state") || "";

  if (!channelId || !channelToken) {
    return NextResponse.json(
      { error: "Missing Google Calendar webhook channel headers." },
      { status: 400 }
    );
  }

  try {
    const result = await processWebhookNotification(
      channelId,
      channelToken,
      resourceState
    );
    if (!result.handled) {
      return NextResponse.json(
        { error: "Channel not recognized." },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, state: result.state });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Webhook processing error.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
