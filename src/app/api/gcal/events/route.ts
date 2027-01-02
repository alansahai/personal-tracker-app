import { NextRequest, NextResponse } from "next/server";
import {
  DirectCalendarEventInput,
  createGoogleCalendarEventForUser,
  verifyFirebaseOwnerRequest,
} from "@/lib/gcal-server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const { uid } = await verifyFirebaseOwnerRequest(req);
    const body = (await req.json().catch(() => null)) as
      | Partial<DirectCalendarEventInput>
      | null;
    if (!body || !body.title || !body.date) {
      return NextResponse.json(
        { error: "Title and YYYY-MM-DD date are required." },
        { status: 400 }
      );
    }

    const event = await createGoogleCalendarEventForUser(uid, {
      kind: body.kind === "birthday" ? "birthday" : "event",
      title: String(body.title),
      date: String(body.date),
      allDay: Boolean(body.allDay),
      startTime: body.startTime ? String(body.startTime) : null,
      endTime: body.endTime ? String(body.endTime) : null,
      location: body.location ? String(body.location) : "",
      description: body.description ? String(body.description) : "",
      reminderMinutesBefore:
        typeof body.reminderMinutesBefore === "number"
          ? body.reminderMinutesBefore
          : null,
    });

    return NextResponse.json({ ok: true, event });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed creating calendar event.";
    const status = message.toLowerCase().includes("forbidden")
      ? 403
      : message.toLowerCase().includes("permission") ||
        message.toLowerCase().includes("not connected")
      ? 400
      : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
