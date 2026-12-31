import { describe, expect, it } from "vitest";
import {
  computeFocusTimerProgress,
  createFocusSession,
  formatCountdown,
  pauseFocusSession,
  resumeFocusSession,
} from "@/lib/focus-timer";

describe("focus timer wall-clock persistence logic", () => {
  it("tracks elapsed and remaining time across refresh/background gaps", () => {
    const t0 = 1_700_000_000_000;
    const session = createFocusSession({
      targetType: "habit",
      targetId: "deep-work",
      targetTitle: "Deep Work",
      targetDateKey: "2027-01-05",
      minutes: 25,
      nowMs: t0,
    });

    // Simulate app closed/switched for 10 minutes
    const after10m = computeFocusTimerProgress(session, t0 + 10 * 60 * 1000);
    expect(after10m.remainingMs).toBe(15 * 60 * 1000);
    expect(after10m.progressPct).toBe(40);
    expect(after10m.isComplete).toBe(false);
    expect(formatCountdown(after10m.remainingMs)).toBe("15:00");

    // Pause at 10m, stay paused 30m, then resume + run 15m -> hits 25m
    const paused = pauseFocusSession(session, t0 + 10 * 60 * 1000);
    const whilePaused = computeFocusTimerProgress(paused, t0 + 40 * 60 * 1000);
    expect(whilePaused.elapsedMs).toBe(10 * 60 * 1000);

    const resumed = resumeFocusSession(paused, t0 + 40 * 60 * 1000);
    const atFinish = computeFocusTimerProgress(resumed, t0 + 55 * 60 * 1000);
    expect(atFinish.isComplete).toBe(true);
    expect(atFinish.remainingMs).toBe(0);
    expect(atFinish.loggedMinutes).toBe(25);
  });
});
