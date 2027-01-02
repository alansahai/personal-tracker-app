import { NextRequest, NextResponse } from "next/server";
import {
  syncPlannerTaskToGoogleCalendar,
  verifyFirebaseOwnerRequest,
} from "@/lib/gcal-server";
import { PlannerTask } from "@/types/tracker";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const { uid } = await verifyFirebaseOwnerRequest(req);
    const body = (await req.json().catch(() => null)) as {
      action?: "upsert" | "delete";
      task?: PlannerTask;
    } | null;

    if (!body?.task || !body.task.id) {
      return NextResponse.json(
        { error: "Valid task payload is required." },
        { status: 400 }
      );
    }

    const result = await syncPlannerTaskToGoogleCalendar(
      uid,
      body.action === "delete" ? "delete" : "upsert",
      body.task
    );

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed syncing task with Google Calendar.";
    const status = message.toLowerCase().includes("forbidden")
      ? 403
      : message.toLowerCase().includes("permission") ||
        message.toLowerCase().includes("not connected")
      ? 400
      : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
