import { NextRequest, NextResponse } from "next/server";
import {
  handleOAuthCallbackAndConnect,
  verifyOAuthState,
} from "@/lib/gcal-server";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const code = searchParams.get("code") || "";
  const state = searchParams.get("state") || "";
  const oauthError = searchParams.get("error") || "";

  let origin = req.nextUrl.origin;
  if (state) {
    try {
      origin = verifyOAuthState(state).origin;
    } catch {
      origin = req.nextUrl.origin;
    }
  }

  if (oauthError) {
    const target = new URL(origin);
    target.searchParams.set("tab", "settings");
    target.searchParams.set("gcal", oauthError === "access_denied" ? "denied" : "error");
    return NextResponse.redirect(target);
  }

  if (!code || !state) {
    const target = new URL(origin);
    target.searchParams.set("tab", "settings");
    target.searchParams.set("gcal", "missing_code");
    return NextResponse.redirect(target);
  }

  try {
    const result = await handleOAuthCallbackAndConnect(code, state);
    const target = new URL(result.origin);
    target.searchParams.set("tab", "settings");
    target.searchParams.set("gcal", "connected");
    return NextResponse.redirect(target);
  } catch (err) {
    const target = new URL(origin);
    target.searchParams.set("tab", "settings");
    target.searchParams.set("gcal", "error");
    target.searchParams.set(
      "gcalMessage",
      err instanceof Error ? err.message.slice(0, 180) : "Connection failed"
    );
    return NextResponse.redirect(target);
  }
}
