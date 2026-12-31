export interface FocusTimerSession {
  id: string;
  targetType: "habit" | "task";
  targetId: string;
  targetTitle: string;
  targetDateKey: string;
  durationMs: number;
  startedAtMs: number | null;
  accumulatedMs: number;
  status: "running" | "paused" | "finished";
}

export const FOCUS_TIMER_STORAGE_KEY = "alan_tracker_focus_timer_v1";

export function createFocusSession(params: {
  targetType: "habit" | "task";
  targetId: string;
  targetTitle: string;
  targetDateKey: string;
  minutes: number;
  nowMs?: number;
}): FocusTimerSession {
  const nowMs = params.nowMs ?? Date.now();
  const safeMins = Math.max(1, Math.min(240, Math.round(params.minutes)));
  return {
    id: `${params.targetType}-${params.targetId}-${nowMs}`,
    targetType: params.targetType,
    targetId: params.targetId,
    targetTitle: params.targetTitle,
    targetDateKey: params.targetDateKey,
    durationMs: safeMins * 60 * 1000,
    startedAtMs: nowMs,
    accumulatedMs: 0,
    status: "running",
  };
}

export function pauseFocusSession(
  session: FocusTimerSession,
  nowMs: number = Date.now()
): FocusTimerSession {
  if (session.status !== "running" || session.startedAtMs === null) {
    return session;
  }
  const delta = Math.max(0, nowMs - session.startedAtMs);
  return {
    ...session,
    accumulatedMs: session.accumulatedMs + delta,
    startedAtMs: null,
    status: "paused",
  };
}

export function resumeFocusSession(
  session: FocusTimerSession,
  nowMs: number = Date.now()
): FocusTimerSession {
  if (session.status !== "paused") return session;
  return {
    ...session,
    startedAtMs: nowMs,
    status: "running",
  };
}

export function computeFocusTimerProgress(
  session: FocusTimerSession,
  nowMs: number = Date.now()
): {
  elapsedMs: number;
  remainingMs: number;
  progressPct: number;
  isComplete: boolean;
  loggedMinutes: number;
} {
  const liveDelta =
    session.status === "running" && session.startedAtMs !== null
      ? Math.max(0, nowMs - session.startedAtMs)
      : 0;
  const elapsedMs = session.accumulatedMs + liveDelta;
  const remainingMs = Math.max(0, session.durationMs - elapsedMs);
  const progressPct =
    session.durationMs > 0
      ? Math.min(100, Math.round((elapsedMs / session.durationMs) * 100))
      : 100;
  const isComplete = elapsedMs >= session.durationMs;
  const loggedMinutes = Math.max(
    1,
    Math.round(Math.min(elapsedMs, session.durationMs) / 60000)
  );
  return {
    elapsedMs,
    remainingMs,
    progressPct,
    isComplete,
    loggedMinutes,
  };
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
