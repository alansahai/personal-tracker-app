# Blocked & Unverified Items (`BLOCKED.md`)

## 1. Firestore Emulator Test Suite (`npm run test:emulator`)
- **Status**: `NOT RUN`
- **Attempt 1**: Executed `npm run test:emulator` (`firebase emulators:exec --project alan-personal-tracker --only firestore "vitest run tests/emulator.rules.test.ts"`). Failed with:
  `Error: Could not spawn java -version. Please make sure Java is installed and on your system PATH.`
- **Attempt 2**: Searched system `PATH`, `C:\Program Files`, `C:\Program Files (x86)`, `AppData\Local`, `C:\`, `D:\`, and `winget list` for Java/JDK/Temurin/Adoptium/Corretto/Zulu/OpenJDK. Confirmed no JDK is installed on this Windows host (host-level software installation requires user action outside project scope).
- **Mitigation**:
  - Wrote the full emulator test suite in `tests/emulator.rules.test.ts` covering owner/verified-email rules, habit delete denial, V1 habit/task backward compatibility, `habitLogs/` atomic increments, `logs/` freeze, migration idempotency, backup restore round-trip, rollback copy, and Phase 2–4 rules (`restDays`, `yearSummaries`, `goals`, `weeklyReviews`, `dayNotes`).
  - Verified TypeScript & ESLint compilation of `tests/emulator.rules.test.ts` (`tsc --noEmit` and `npm run lint` passed).
  - Verified REST helper pagination and `copyHabitLogsBackToLegacyLogs` logic with mocked HTTP tests in `tests/schemas-backup-migration.test.ts`.
- **Action Needed**: Install JDK 25+ on the runner (`winget install EclipseAdoptium.Temurin.25.JDK`), refresh `PATH` / reopen terminal (Temurin 21 alone fails with `firebase-tools no longer supports Java version before 25`), and run `npm run test:emulator`.

## 2. Live Browser Testing Against Signed-In Emulator Session
- **Status**: `PARTIAL`
- **Reason**: `firebase-tools` `16.0.1` requires JDK 25+ (only JDK 21 was installed locally), so the Firebase Auth + Firestore Emulator cannot start locally yet. Per hard limits, live Firebase config must never be used for `npm run dev` or browser tests.
- **Mitigation**: Browser verification uses `NEXT_PUBLIC_USE_EMULATOR=true` (`demo-personal-tracker`) to test the AuthGate, responsive layouts (`360x800` and `1280x800`), dark/light theming, contrast, console errors, and network requests without touching live Firebase. Authenticated dashboard flows are covered by pure unit tests and `tests/emulator.rules.test.ts` (awaiting JDK 21).
