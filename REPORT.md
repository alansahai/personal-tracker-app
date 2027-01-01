# Phase 1–4 Engineering Report — Alan S · Habit & Goal Tracker

Branch: `feat/phase-1-data-integrity`  
Status: Local implementation and unit verification complete; **no git push, branch merge, production deployment, Firestore rules publish, or live Firebase write was executed.**

---

## 1. Summary of Completed Work (Done)

### Phase 1 — Data Integrity & Security
- **Local Date Safety & DST/IST Boundary Logic (`src/lib/dates.ts`)**:
  - Normalized day keys to wall-clock `YYYY-MM-DD` strings via `toLocalDateKey`, `toDateKeyInTimeZone`, and UTC calendar-day arithmetic (`diffCalendarDays`, `addCalendarDays`, `getIsoWeekBounds`).
- **Atomic Per-Habit-Per-Day Model & Snapshots (`src/types/tracker.ts`, `src/lib/scoring.ts`, `src/context/TrackerContext.tsx`)**:
  - Replaced nested day maps in `logs/` with flat `habitLogs/{YYYY-MM-DD}__{habitId}` documents.
  - Snapshots `minTargetSnapshot` and `stretchTargetSnapshot` onto each `HabitLog` so target edits never rescore historical days.
  - Derived `completed` and `stretched` purely from numeric `value` against snapshots (`deriveHabitLogStatus`), avoiding drift during concurrent updates (`increment(delta)` / transactions).
  - Added habit `startDate` and `archivedAt` boundaries so days are scored solely on habits active on that calendar date (`isHabitActiveOnDate`).
- **Google-Only Verified Auth & Hardened Firestore Rules (`src/components/AuthGate.tsx`, `firestore.rules`, `public/sw.js`)**:
  - Removed Email/Password sign-in UI and handlers; restricted client + rules to `alansahai123@gmail.com` with `email_verified == true`.
  - Removed recursive `{document=**}` allow rule; defined explicit per-collection match blocks denying deletes on user profile, `habits`, `habitLogs`, `yearSummaries`, `weeklyReviews`, and `migrations`.
  - Froze legacy `users/{uid}/logs` read-only (`allow create, update, delete: if false`) while keeping V1 habit/task compatibility for documents missing V2 optional fields.
  - Bumped PWA service worker cache to `alan-tracker-v2` (`public/sw.js`) and added `controllerchange` reload protection (`src/context/TrackerContext.tsx`) so stale cached clients cannot keep writing to legacy collections.
- **Schema Validation, Migrations, Backups & Non-Destructive Rollback (`src/lib/schemas.ts`, `src/lib/migration.ts`, `src/lib/backup.ts`, `scripts/`)**:
  - Added Zod validation and normalizers plus `schemaVersion = 2`.
  - Implemented idempotent V1-to-V2 dry-run and apply flows (`scripts/migrate-v1-to-v2.mjs`, Settings UI dry-run viewer) displaying assumed `startDate` values and target snapshots before writing.
  - Added paginated read-only JSON export (`scripts/export-backup.mjs`, `scripts/firestore-rest-helpers.mjs`, Settings JSON/CSV export) and validated JSON restore (`importBackupToFirestore`), extended to cover `restDays`, `yearSummaries`, `goals`, `weeklyReviews`, and `dayNotes`.
  - Implemented `scripts/rollback-habitlogs-to-logs.mjs` (`copyHabitLogsBackToLegacyLogs`) which copies post-cutover `habitLogs/` entries back into `logs/` without deleting `habitLogs/`.
- **Emulator Isolation (`src/lib/firebase.ts`, `DECISIONS.md`, `BLOCKED.md`)**:
  - Isolated local development and tests to `demo-personal-tracker` + local emulators when `NEXT_PUBLIC_USE_EMULATOR=true`.

### Phase 2 — Future-Proofing
- **Multi-Year & Leap-Year Support (`src/lib/dates.ts`, `src/lib/scoring.ts`, `src/components/MonthlyRecapCard.tsx`, `public/manifest.json`)**:
  - Removed hardcoded year strings and `365`-day denominators; added `isLeapYear`, `getDaysInYear`, and `deriveAvailableYears`.
  - Added per-year motto/focus metadata (`profile.yearSettings`) and persisted `yearSummaries/{year}` rollups (`saveYearSummary`).
  - Bounded `habitLogs` and `dayNotes` listeners to `[${selectedYear - 1}-12-01, ${selectedYear}-12-31]` so Firestore reads stay capped across years while preserving Dec–Jan streak boundaries.
- **Reliability & CI (`src/components/ErrorBoundary.tsx`, `src/app/error.tsx`, `src/app/global-error.tsx`, `.github/workflows/ci.yml`)**:
  - Added React Error Boundaries around each view + root/global error routes and loading skeletons (`src/app/page.tsx`).
  - Added GitHub Actions workflow running `eslint`, `tsc --noEmit`, `vitest`, emulator build, and `test:emulator` (with Temurin JDK 25 on CI for `firebase-tools` `16.0.1`).

### Phase 3 — Daily Use
- **Flexible Schedules & Bounded Rest Days (`src/lib/scoring.ts`, `src/components/HabitTrackerView.tsx`, `src/components/QuickLogBar.tsx`, `src/components/ContributionHeatmap.tsx`)**:
  - Added `daily`, `weekdays`, and `weekly_count` (`N times/week`) habit schedules (`isHabitDueOnDate`, `formatScheduleLabel`).
  - Added bounded rest days (`restDays/{YYYY-MM-DD}`, `MAX_REST_DAYS_PER_MONTH = 2`) that preserve streaks and display an explicit `R` marker.
- **Offline Sync Status, Undo, & Task Controls (`src/context/TrackerContext.tsx`, `src/components/UndoToast.tsx`, `src/components/TaskPlannerView.tsx`, `src/components/NotificationBar.tsx`)**:
  - Configured persistent multi-tab Firestore local cache when not running against the emulator (`persistentLocalCache`).
  - Exposed live `syncStatus` (`synced | syncing | offline`) in the header bar using `onSnapshotsInSync` and `metadata.hasPendingWrites`.
  - Added `UndoToast` (8s undo window for task/goal deletions and rest-day toggles), task `recurrence` (`none | daily | weekdays | weekly | monthly`), `subtasks`, and `snoozedUntil`.
- **Heatmap Legend & Accessible Contrast (`src/components/ContributionHeatmap.tsx`, `src/app/globals.css`, `src/lib/themes.ts`)**:
  - Added Level `0–4` + Rest (`R`) legend and non-color indicators (center dot on Level 4 stretch, `R` on rest days, `aria-label` descriptions, keyboard arrow navigation).
  - Normalized CSS color variables via `light-dark(...)` and `--tone-green / --tone-amber / --tone-rose / --tone-sky` across all 3 palettes (`github-green`, `ocean-blue`, `amber-fire`) in dark and light modes.
- **Web Push Options Documentation (`docs/web-push-options.md`)**:
  - Documented zero-cost scheduling trade-offs (Vercel Cron Hobby, GitHub Actions Cron, Cloudflare Workers Cron, Local Notification API) without introducing paid services.

### Phase 4 — New Features (Implemented in Requested Order)
1. **Today View (`src/components/TodayView.tsx`, `src/app/page.tsx`)**: Default landing view combining an SVG completion progress ring, due habits with quick log/rest-day toggle, and urgent/overdue tasks with snooze controls.
2. **Focus Timer (`src/lib/focus-timer.ts`, `src/components/FocusTimerBanner.tsx`)**: Startable from duration (`Minutes`) habits or planner tasks; persists wall-clock timestamps in `localStorage`, recovers accurately across page reloads and app switching (`visibilitychange`), and logs minutes or completes tasks directly on finish.
3. **Goals & Milestones (`src/lib/goals.ts`, `src/components/GoalsView.tsx`)**: Annual and `Q1–Q4` goals linked to habits, tasks, and interactive milestones with deterministic completion %, elapsed-time pacing (`on_track`, `behind`, `completed`, `upcoming`), and Firestore validation (`goals/{goalId}`).
5. **Weekly Review & Insights (`src/lib/insights.ts`, `src/components/WeeklyReviewCard.tsx`)**: Purely client-computed weekday consistency (`Mon–Sun`), week-over-week trend delta, recent unexcused streak breaks (excluding Rest Days), top 28-day bottlenecks, carry-over notes, and editable weekly reflections (`weeklyReviews/{YYYY-Www}`).
6. **Daily Journal (`src/components/DailyJournalEditor.tsx`, `src/components/ContributionHeatmap.tsx`, `src/components/TodayView.tsx`)**: Short daily reflection note (`<= 1000` chars) and optional 5-state mood (`great | good | neutral | low | tough`) persisted in year-scoped `dayNotes/{YYYY-MM-DD}`, opened directly from heatmap day squares or Today View.
7. **Command Palette & Quick Add (`src/components/CommandPalette.tsx`, `src/app/page.tsx`)**: Global `Ctrl/Cmd+K` shortcut plus mobile/desktop header Quick button to navigate tabs, toggle/increment Today's habits, launch focus timers, or quick-add tasks and habits inline.
9. **Calendar `.ics` Export (`src/lib/ics.ts`, `src/lib/download.ts`, `src/components/TaskPlannerView.tsx`)**: Generates RFC 5545 `.ics` calendar exports for pending task deadlines (all-day exclusive end dates, timed deadlines, CRLF folding, and `RRULE` support for recurring tasks).
10. **PWA Install Button on Profile (`src/components/PwaInstallButton.tsx`, `src/components/DashboardView.tsx`, `src/components/SettingsView.tsx`)**: Captures `beforeinstallprompt` from app boot (`initPwaInstallListener`), detects installed standalone mode, triggers native install when supported, and falls back to explicit iOS Safari / Android Chrome install steps.

---

## 2. Partly Done & Not Done / Blocked Items

### Partly Done
- **Browser UI Verification**:
  - Verified `http://localhost:3100` (started strictly with `NEXT_PUBLIC_USE_EMULATOR=true` and `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-personal-tracker`) across desktop `1280x800` and mobile `360x800`, plus `/manifest.json` (`200 OK`), zero console errors, zero failed network requests, zero horizontal overflow, and zero live Firebase network traffic.
  - Because Google OAuth sign-in against live Firebase is prohibited locally and local Auth/Firestore Emulators require JDK 25+ (`firebase-tools` `16.0.1`), post-auth interactive tabs (`Today`, `Portfolio`, `Habits`, `Planner`, `Goals`, `Settings`) are verified by TypeScript/unit tests/production build rather than a live signed-in browser click-through.

### Not Done / Blocked
- **Firestore Emulator Rules & Integration Suite (`npm run test:emulator`)**:
  - **Status**: `NOT RUN` (see [BLOCKED.md](file:///d:/SRIT/ALAN'S%20PERSONAL%20TRACKER/BLOCKED.md)).
  - **Reason**: `firebase-tools` `16.0.1` requires Java / JDK 25+ (`firebase-tools no longer supports Java version before 25`). Only JDK 21 (`EclipseAdoptium` `21.0.13.1`) was installed on the machine.
  - **Coverage written**: Full security rules, legacy V1 doc compatibility, `logs/` freeze, migration idempotency, backup restore round-trip, rollback copy, and Phase 2–4 collections (`restDays`, `yearSummaries`, `goals`, `weeklyReviews`, `dayNotes`) are written in `tests/emulator.rules.test.ts` and typechecked cleanly.
- **Web Push Backend Scheduler**: Intentionally **not implemented** per instructions (`docs/web-push-options.md` only).
- **Live Push / Merge / Deploy / Rules Publish / Migration**: Intentionally **not executed** per hard safety limits.

---

## 3. Test & Verification Results

Latest verification run executed on branch `feat/phase-1-data-integrity` with `NEXT_PUBLIC_USE_EMULATOR=true` and `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-personal-tracker`:
- **Unit & Integration Tests (`npm test`)**: **7 test files passed, 32 tests passed (0 failed, 0 skipped)**:
  - `tests/dates.test.ts` — 8 passed (IST midnight boundaries, leap years, recurring deadlines, ISO week bounds, dynamic year derivation)
  - `tests/scoring.test.ts` — 7 passed (snapshot scoring, derived completion, active start/archive windows, weekday & `weekly_count` schedules, rest days, year summaries)
  - `tests/schemas-backup-migration.test.ts` — 7 passed (Zod schemas, dry-run migration inference, CSV/JSON export & validation, REST pagination/rollback helpers, `DayNote`/`WeeklyReview`/`Goal` normalization)
  - `tests/focus-timer.test.ts` — 1 passed (wall-clock elapsed/pause/completion calculations)
  - `tests/goals.test.ts` — 5 passed (annual/quarterly bounds, milestone+task pacing, behind detection, `weekly_count` + rest-day habit scoring, upcoming state)
  - `tests/insights.test.ts` — 2 passed (ISO week boundary keys, weekday consistency, trend delta, streak-break rest-day exclusion)
  - `tests/ics.test.ts` — 2 passed (all-day leap-day `.ics`, timed midnight crossing, RFC 5545 escaping & `RRULE`)
- **Lint (`npm run lint`)**: Passed (`eslint .`, 0 errors/warnings).
- **Type Check (`npm exec tsc -- --noEmit`)**: Passed (0 errors).
- **Production Build (`npm run build`)**: Passed (static routes `/` and `/_not-found` built cleanly).
- **Emulator Security Rules (`npm run test:emulator`)**: **NOT RUN** (`firebase-tools` `16.0.1` requires JDK 25+; only JDK 21 installed on Windows host).

---

## 4. Manual Steps for You

1. **Install JDK 25+ (if running emulator tests locally)**, reopen PowerShell (or refresh `PATH`), and run `npm run test:emulator`:
   ```powershell
   winget install EclipseAdoptium.Temurin.25.JDK
   $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
   java -version
   npm run test:emulator
   ```
   *(GitHub Actions `.github/workflows/ci.yml` installs Temurin 25 and runs `npm run test:emulator` automatically on push.)*
2. **Disable Email/Password Sign-In in Firebase Console**:
   - Open Firebase Console -> **Authentication -> Sign-in method** -> Disable **Email/Password** (keep only **Google** enabled).
3. **Confirm Authorized OAuth Domains**:
   - Verify your Vercel production domain (`alan-personal-tracker-app.vercel.app`) is listed under Firebase Console -> Authentication -> Settings -> **Authorized domains**, and its `/__/auth/handler` redirect URI exists in Google Cloud Console OAuth credentials.
4. **Review & Push**:
   - Inspect commits on `feat/phase-1-data-integrity` (`git log main..feat/phase-1-data-integrity`), merge to `main`, and push when ready.

---

## 5. Production Cutover & Rollback Checklist

Follow this exact order to guarantee **zero lost writes** and a **safe non-destructive rollback path**:

### Safe Cutover Order
1. **Take Pre-Freeze Backup #1 (Read-Only)**:
   ```powershell
   node scripts/export-backup.mjs
   ```
   Confirm the generated JSON file in `backups/` contains all expected habits, logs, and tasks.
2. **Freeze Legacy `logs/` & Deploy V2 App Code**:
   - Temporarily deploy an intermediate rule change (or publish `firestore.rules` with `logs/` set to `allow read: if isOwner(userId); allow create, update, delete: if false;` BEFORE full cutover if any stale client could still write to `logs/`).
   - Deploy the updated Next.js app to Vercel so the new Service Worker (`alan-tracker-v2`) forces old PWA clients to reload and stop writing to `logs/`.
3. **Take Final Pre-Migration Backup #2**:
   ```powershell
   node scripts/export-backup.mjs
   ```
   *(Captures any writes made between Backup #1 and the `logs/` freeze.)*
4. **Do Not Log in App -> Run Migration Dry-Run**:
   ```powershell
   node scripts/migrate-v1-to-v2.mjs
   ```
   Inspect printed `assumedStartDate` and target snapshot assumptions for every habit and log entry.
5. **Apply Migration & Verify**:
   ```powershell
   node scripts/migrate-v1-to-v2.mjs --apply
   ```
   Re-run dry-run (`node scripts/migrate-v1-to-v2.mjs`) to verify idempotency (`0` remaining upgrades).
6. **Publish Full Hardened Security Rules**:
   - Publish `firestore.rules` (`firebase deploy --only firestore:rules`), enabling strict V2 schema rules for `habitLogs/`, `restDays/`, `yearSummaries/`, `goals/`, `weeklyReviews/`, and `dayNotes/`.
7. **Smoke-Test Production App**:
   - Sign in with verified Google `alansahai123@gmail.com`, verify Today/Portfolio/Heatmap history, log a test check-in, and download a Settings JSON backup.

### Non-Destructive Rollback Procedure
If any issue appears after cutover:
1. **Never delete `users/{uid}/habitLogs/`** — post-cutover logs exist only there.
2. **Copy Post-Cutover V2 Logs Back into Legacy `logs/`**:
   ```powershell
   node scripts/rollback-habitlogs-to-logs.mjs
   ```
   *(Reads `habitLogs/` and merges them back into `logs/{YYYY-MM-DD}` cleanly while leaving `habitLogs/` untouched.)*
3. **Revert App & Rules**:
   - Promote the previous Vercel deployment and revert Firestore rules in Firebase Console / Git if rolling back completely to V1.
