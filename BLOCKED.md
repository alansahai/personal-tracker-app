# Blocked & Partial Items (`BLOCKED.md`)

## 1. Firestore Emulator Test Suite (`npm run test:emulator`)
- **Status**: `PASSED (UNBLOCKED)` (executed locally with Eclipse Temurin JDK `25.0.5.1` on 2027-01-01)
- **Result**: `Test Files 1 passed (1), Tests 6 passed (6)` in [tests/emulator.rules.test.ts](tests/emulator.rules.test.ts) (`3.07s`, exit code `0`).
  - Owner verified-email enforcement (`alansahai123@gmail.com` + `email_verified == true`)
  - Habit deletion denial & field validation
  - Existing V1 habit/task backward compatibility
  - `habitLogs/` schema, absence of separate `completed` boolean, atomic `increment(delta)`, and read-only legacy `logs/`
  - Idempotent V1->V2 migration, backup restore round-trip, and non-destructive rollback copy
  - Phase 2–4 collections (`restDays`, `yearSummaries`, `goals`, `weeklyReviews`, `dayNotes`)

## 2. Live Browser Testing Against Signed-In Emulator Session
- **Status**: `PARTIAL`
- **Reason**: AuthGate, light/dark CSS tokens, mobile/desktop responsiveness (`360x800`, `1280x800`), `/manifest.json`, and zero-live-Firebase telemetry were verified in the browser against emulator config. Authenticated multi-tab UI flows are covered by TypeScript + Vitest unit/emulator suites rather than live Google OAuth login (live Firebase writes are prohibited during local verification).
