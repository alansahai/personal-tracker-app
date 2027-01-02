# Engineering Report — Alan S · 2027 Personal Tracker & Personal OS Modules

Branch: `feat/meetings-and-habit-polish` (branched from `main` `e3dcd6b`)  
Status: Implementation, unit tests, lint, TypeScript check, production build, and live emulator browser QA complete; **no `git push`, branch merge, Vercel deployment, Firestore rules publish, or live Firebase write was executed.**

---

## 1. Summary of Completed Work (Done)

### Foundation Already on `main` (Phases 1–4)
All foundational Phase 1–4 architecture remains intact on this branch:
- **Phase 1 — Data Integrity & Security**: Local `YYYY-MM-DD` date handling (`src/lib/dates.ts`), atomic `habitLogs/{YYYY-MM-DD}__{habitId}` documents with `minTargetSnapshot`/`stretchTargetSnapshot` and derived completion (`src/lib/scoring.ts`), Google-only verified-email auth & hardened `firestore.rules` (no recursive `{document=**}`, frozen read-only `logs/`), service worker cache `alan-tracker-v2` with update reload, Zod validation, `scripts/export-backup.mjs`, `scripts/migrate-v1-to-v2.mjs` with dry-run, `scripts/rollback-habitlogs-to-logs.mjs`, and emulator isolation (`src/lib/firebase.ts`).
- **Phase 2 — Future-Proofing**: Dynamic leap-year-aware calendar helpers (`deriveAvailableYears`, `isLeapYear`, `getDaysInYear`), per-year goals/motto (`yearSummaries/{year}`), React Error Boundaries, and `.github/workflows/ci.yml`.
- **Phase 3 — Daily Use**: `daily | weekdays | weekly_count` habit schedules, bounded rest days (`restDays/{YYYY-MM-DD}`), persistent Firestore cache + live `syncStatus`, `UndoToast`, task recurrence/subtasks/snooze, `0–4` + Rest heatmap legend, dark/light + 3 accent palettes (`github-green`, `ocean-blue`, `amber-fire`), and `docs/web-push-options.md`.
- **Phase 4 Core Views**: `TodayView`, `FocusTimerBanner` (`localStorage`-backed), `GoalsView` (annual & quarterly pacing), `WeeklyReviewCard`, `DailyJournalEditor`, `CommandPalette`, `.ics` export, and `PwaInstallButton`.

### Feature 1 — Project Log (Committed `cfb5cd8`, polished `a952bee`)
- **Projects Collection & Lifecycle (`src/types/tracker.ts`, `src/lib/schemas.ts`, `src/components/ProjectsView.tsx`, `src/context/TrackerContext.tsx`, `firestore.rules`)**:
  - Added `users/{uid}/projects/{projectId}` with `name`, `description`, `status` (`active | paused | completed | archived`), `startDate`, `deadline`, validated `https/http` `links`, dated `progressNotes` with optional `blocker` text, `archived`, and `archivedAt`.
  - Archive-only lifecycle (`archiveProject` / `unarchiveProject`; `allow delete: if false;` in `firestore.rules`).
- **Single-Source Synced Project Tasks, Reminders & `.ics` `VALARM` (`src/components/TaskEditorModal.tsx`, `src/components/TaskPlannerView.tsx`, `src/components/NotificationBar.tsx`, `src/lib/dates.ts`, `src/lib/ics.ts`, `src/components/TodayView.tsx`)**:
  - Extended `PlannerTask` with optional `projectId`, `isReminder`, and `reminderMinutesBefore`. Each task is stored once in `users/{uid}/tasks/{taskId}` and appears synchronously across **Projects**, **Planner**, **NotificationBar** (`isTaskAlertDue`), and **Today** (`TodayView` deduplicates matching project tags).
  - Updated `src/lib/ics.ts` so tasks with `isReminder: true` emit RFC 5545 `BEGIN:VALARM` blocks (`TRIGGER:-PT{reminderMinutesBefore}M`). Supports per-project and global `.ics` calendar exports.
- **Goal Linking & Privacy (`src/lib/goals.ts`, `src/components/GoalsView.tsx`, `src/components/DashboardView.tsx`)**:
  - Extended `Goal` with `linkedProjectIds`, allowing Goals to link to Projects (`GoalsView` + Project badges).
  - Kept project tasks (`!t.projectId`) and the Projects module off `DashboardView` (`Portfolio`) and the signed-out gate.

### Feature 2 — Expense Log in INR (Committed `f8621e8`)
- **Integer Paise Domain & Pure Helpers (`src/types/tracker.ts`, `src/lib/expenses.ts`, `src/lib/schemas.ts`)**:
  - Added `rupeesInputToPaise`, `paiseToRupeesInput`, `formatInrFromPaise`, `computeDueRecurringExpenses`, `computeMonthlyExpenseSummary`, and RFC-safe `exportExpensesToCsv`.
  - Stored expenses (`users/{uid}/expenses/{id}`), recurring rules (`users/{uid}/expenseRecurrences/{id}`), and settings/categories/budgets (`users/{uid}/expenseSettings/default`) strictly in integer paise with payment modes limited to `UPI | Cash | Card`.
  - Explicitly banned financial account fields (`cardNumber`, `accountNumber`, `bankAccount`, `cvv`, `ifsc`, etc.) in strict Zod schemas and `firestore.rules`.
- **UI, Duplicate-Free Recurrence, Undo & Budgets (`src/components/ExpensesView.tsx`, `src/context/TrackerContext.tsx`)**:
  - Quick add with INR input, edit modal, `UndoToast` restoration after delete, editable categories, monthly and per-category budget progress bars + over-budget warnings, monthly SVG/bar charts by category & day, payment/category/search filters, CSV download, and duplicate-free batched recurring sync using deterministic IDs (`rec_${templateId}__${dateKey}`).

### Feature 3 — Dedicated Diary Tab (Committed `89b9ae6`)
- **Backwards-Compatible Extension of `dayNotes` (`src/types/tracker.ts`, `src/lib/schemas.ts`, `src/context/TrackerContext.tsx`, `firestore.rules`)**:
  - Extended `DayNote` with optional `title`, `tags` (`<= 15`), `prompt`, and raised `note` limit to `25000` chars while maintaining full backwards compatibility with all existing short journal entries.
  - Changed `dayNotes` listener to load across all years and updated `saveDayNote(dateKey, note, mood, extra?)` to preserve existing `title`, `tags`, and `prompt` when edited via `DailyJournalEditor`.
- **Diary Workspace (`src/lib/diary.ts`, `src/components/DiaryView.tsx`, `src/components/DailyJournalEditor.tsx`)**:
  - Dedicated `Diary` view featuring `850ms` debounced autosave (with `Saving...` / `Autosaved` indicator + manual save flush), one entry per local `YYYY-MM-DD`, Calendar & List views, full-text/tag/mood search, optional curated writing prompts, **On This Day** (`MM-DD` prior-year flashback cards), and a side-by-side **Day Activity** panel displaying completed habits & tasks for the selected date.

### Feature 4 — Achievement Vault (Committed `667b324`)
- **Links/Metadata-Only Vault (`src/types/tracker.ts`, `src/lib/achievements.ts`, `src/lib/schemas.ts`, `src/components/VaultView.tsx`, `firestore.rules`)**:
  - Added `users/{uid}/achievements/{id}` for `certificate | patent | hackathon | event | other` entries with `title`, `type`, `date`, `issuer`, `description`, `tags`, and `https/http` reference `links` (**no file uploads**, zero `<input type="file">`).
  - Built Vault UI with add/edit/delete (+ `UndoToast`), type filters, text/tag search, and plain-text **Resume Export** (`formatAchievementsForResume`) with live preview, one-click clipboard copy, and `.txt` download.

### Cross-Cutting Compliance Across All 4 Features
- **Backups & Migration Compatibility (`src/lib/backup.ts`, `scripts/export-backup.mjs`, `src/components/SettingsView.tsx`, `tests/schemas-backup-migration.test.ts`)**:
  - Extended JSON backup export and Firestore backup import cleanly for `projects`, `expenses`, `expenseRecurrences`, `expenseSettings`, updated `dayNotes`, and `achievements`. Older V1/V2 backups without the new collections continue to validate and import cleanly.
- **Navigation, Command Palette & Mobile `360px` Polish (`src/app/page.tsx`, `src/components/CommandPalette.tsx`)**:
  - Added compact `More` sheet on mobile keeping bottom navigation uncluttered, plus Command Palette (`Ctrl/Cmd+K` and mobile `Quick` button) quick-add forms and navigation actions for Projects, Expenses, Diary, and Achievements alongside Habits and Tasks.

---

### Feature 5 — Habit Counter Editing, Forgotten-Day Catch-Up & Delete Separation + Meeting Notes (MoM) Tracker (`feat/meetings-and-habit-polish`)
- **Habit Counter & Yesterday Editing (`src/components/HabitLogEditorModal.tsx`, `src/components/QuickLogBar.tsx`, `src/components/ContributionHeatmap.tsx`, `src/components/TodayView.tsx`, `src/components/HabitTrackerView.tsx`, `src/components/DashboardView.tsx`, `firestore.rules`)**:
  - Unified `<HabitLogEditorModal />` across all 4 habit views so any habit (`Yes / No`, `Count`, `Minutes`) can be toggled (`Done` / `Not Done`), adjusted with `-1` / `+1` / `+5` or exact numeric input, and annotated on Today, Yesterday, or any clicked Heatmap date — with **zero Delete Habit buttons** inside Portfolio or Today.
  - Enabled owner-only habit deletion in `firestore.rules` (`allow delete: if isOwner(userId)` on `habits/{habitId}`) exposed strictly inside `HabitTrackerView` (`"Delete Habit Permanently?"` modal with `"Archive Instead"` + `UndoToast`), while keeping `habitLogs/` and legacy `logs/` delete-protected.
- **Meeting Notes & MoM Tracker (`src/lib/meetings.ts`, `src/lib/categories.ts`, `src/components/InlineCategorySelect.tsx`, `src/components/MeetingCategorySelect.tsx`, `src/components/MeetingsView.tsx`, `src/components/CommandPalette.tsx`, `src/lib/backup.ts`, `scripts/export-backup.mjs`)**:
  - Dedicated `Meetings` tab (`AppTabId` `"meetings"`, nested cleanly in mobile `More`, desktop nav, and `CommandPalette`, strictly excluded from `DashboardView` and signed-out views) with `850ms` autosave, Google Calendar event pre-fill, Decisions, and 1-tap `+ Push to Planner` action items (`linkedTaskId`).
  - Dynamic Firestore-backed categories (`Church`, `College`, `Office`, `Other`, plus user-created custom categories persisted in `users/{uid}/meetingSettings/config`).
  - Supports Archive/Unarchive plus protected Delete (`UndoToast` immediate delete for empty drafts; confirm modal for non-empty minutes).
- **App-UI PNG & Option-A PDF Export (`src/lib/meetingExport.ts`, `src/components/MeetingExportModal.tsx`, `src/app/globals.css`)**:
  - Live `App Dark` / `Clean Light` share card preview matching the active theme/palette with customizable header label and visibility checkboxes, zero-dependency 2x high-DPI `.png` download / Web Share API, zero-dependency multi-page `.pdf` binary generator (`DCTDecode`), `@media print` vector sheet, and Markdown copy.

### Feature 6 — Two-Way Google Calendar Sync & Gmail/Gemini/Wallet Booking Events (`feat/meetings-and-habit-polish`)
- **Two-Way Push to Google Calendar (`src/lib/gcal-server.ts`, `src/app/api/gcal/events/route.ts`, `src/app/api/gcal/task-sync/route.ts`, `src/context/TrackerContext.tsx`, `src/components/CalendarEventCreatorModal.tsx`, `src/components/TaskEditorModal.tsx`)**:
  - Upgraded OAuth scopes to `https://www.googleapis.com/auth/calendar.events` + `https://www.googleapis.com/auth/calendar.calendarlist.readonly` and persisted `canWrite` in `users/{uid}/calendarMeta/googleCalendar`.
  - Added `<CalendarEventCreatorModal />` (accessible from both **Today** `+ Event` and **Planner** `+ Event / Birthday`) to create timed or all-day Google Calendar Events and annual recurring Birthdays (`RRULE:FREQ=YEARLY`, `extendedProperties.private.trackerKind: "birthday"`) directly on `"primary"` and mirror them immediately into `users/{uid}/calendarEvents`.
  - Extended `PlannerTask` (`syncToGoogleCalendar`, `googleEventId`, `googleCalendarId`) with an opt-in checkbox in `<TaskEditorModal />` and automatic upsert/completion-prefix/delete sync via `POST /api/gcal/task-sync` while preserving offline-first local task writes.
- **Gmail / Gemini Ticket & Reminder Parsing (`src/lib/calendar-events.ts`, `src/lib/schemas.ts`, `src/components/NotificationBar.tsx`, `src/components/TodayView.tsx`, `src/components/TaskPlannerView.tsx`, `src/components/SettingsView.tsx`, `firestore.rules`)**:
  - Added `isFromGmail`, `eventType`, and `reminderMinutes` normalization (preferring popup notification lead times when both email and popup overrides exist) without filtering out `eventType: "fromGmail"` items during sync.
  - Surfaced `"From Gmail / Ticket"` and popup reminder badges in **NotificationBar**, **Today**, and **Planner** (including a dedicated `Gmail / Tickets` filter pill and `GCal Synced` / `GCal` task indicators), plus explicit setup guidance in **Settings** covering one-time write-scope reconnect and Google Calendar's *Events from Gmail* setting (noting that Google does not provide a consumer API for direct Google Wallet pass reads outside Gmail/Calendar bookings).

---

## 2. Partly Done & Not Run Items

- **Emulator Security Rules Suite (`npm run test:emulator`) — `NOT RUN INSIDE SANDBOX AFTER NEW RULES EDITS (SANDBOX PROXY BLOCKED)`**:
  - `tests/emulator.rules.test.ts` was updated with the revised verified-owner `habits` deletion assertions, `meetings`/`meetingSettings` rule tests, plus new validation tests for `syncToGoogleCalendar`/`googleEventId`/`googleCalendarId` on `tasks`, `isFromGmail`/`eventType`/`reminderMinutes` on `calendarEvents`, and `canWrite` on `calendarMeta`.
  - Must be run locally outside the sandbox (`npm run test:emulator` with Java 21/25 on PATH) **before** deploying updated `firestore.rules`.
- **Web Push Scheduler**: Intentionally not implemented (`docs/web-push-options.md` documents free scheduling options only).
- **Live Push / Merge / Deploy / Rules Publish**: Intentionally not executed without user approval.

---

## 3. Latest Verification Results (`feat/meetings-and-habit-polish`)

- **Lint (`npm run lint`)**: Passed cleanly (`0` errors, `0` warnings).
- **Type Check (`npm exec tsc -- --noEmit`)**: Passed cleanly (`0` errors).
- **Unit Tests (`npm test`)**: **12 test files passed, 57 tests passed (`0` failed, `0` skipped)** (including updated `tests/calendar-events.test.ts` covering `fromGmail`, popup reminders, and primary annual birthdays).
- **Production Build (`npm run build`)**: Passed cleanly (`12/12` routes generated, including `/api/gcal/events` and `/api/gcal/task-sync`).
- **Live Emulator Browser QA (`http://127.0.0.1:3100/`, `demo-personal-tracker`, `1280x800` desktop & `360x800` mobile)**:
  - Verified signed-out gate isolation, Google Auth sign-in (`alansahai123@gmail.com`), NotificationBar & Today rendering for seeded `"Pushpa 3 - PVR IMAX (Ticket)"` (`From Gmail / Ticket`, `45m reminder`), creating `"Evening Run with Team"` (`15m reminder`, HTTP 200), Planner `Gmail / Tickets` filter (`2` items), creating annual birthday `"Alan Sister Birthday"` (`Birthday`, `1440m reminder`, HTTP 200), creating synced task `"Submit Passport Renewal"` (`GCal Synced` badge + synced calendar entry, HTTP 200), Settings `"Two-Way Push Active"` + `"Sync Now"` (HTTP 200), `0` horizontal overflow on `1280x800` and `360x800`, and `0` uncaught console or HTTP `>= 400` errors.

---

## 4. Manual Steps for You

1. **Run Firestore Emulator Rules Suite Locally Before Deploying Rules**:
   ```powershell
   $env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
   npm run test:emulator
   ```
   Confirm `tests/emulator.rules.test.ts` passes cleanly on your machine.
2. **Verify Firebase Auth & Google Calendar Settings**:
   - Ensure **Email/Password** provider is disabled and **Google** sign-in + authorized domain `alan-personal-tracker-app.vercel.app` remain active.
   - In Google Calendar on the web (**Settings -> Events from Gmail**), ensure *"Show events automatically created by Gmail in my calendar"* is enabled so ticket/booking emails from Gmail/Gemini/Wallet confirmations appear in Google Calendar and sync to the app.
3. **Reconnect Google Calendar Once After Deploying**:
   - Open your live app -> **Settings -> Google Calendar Two-Way Sync** -> click **Reconnect Google Calendar** once so the OAuth refresh token upgrades from read-only (`calendar.readonly`) to two-way (`calendar.events`), enabling direct event, birthday, and Planner task pushes from the app.
4. **Review Commits Before Merging to `main` / Pushing**:
   ```powershell
   git log --oneline main..feat/meetings-and-habit-polish
   ```

---

## 5. Production Deployment & Rollback Order

Follow this exact sequence when deploying updates from `feat/meetings-and-habit-polish`:

### Pre-Flight & Safe Deployment Order
1. **Run Local Rule Tests**: Run `npm run test:emulator` locally (`100%` pass required).
2. **Backup #1 (Read-Only Export)**:
   ```powershell
   node scripts/export-backup.mjs
   ```
   Also export a JSON backup from Settings in the live app. Keep `backups/` and `keys/` out of git.
3. **If V1 -> V2 `habitLogs` Migration Has Not Run Yet**:
   - Freeze legacy `logs/` rule (`allow create, update, delete: if false;` on `users/{uid}/logs/{day}`), take Backup #2 (`node scripts/export-backup.mjs`), deploy app code so PWA service worker updates, run `node scripts/migrate-v1-to-v2.mjs` (dry-run), then `node scripts/migrate-v1-to-v2.mjs --apply`, and verify idempotency.
   - *(If your live database is already on `habitLogs/` V2, simply proceed with Backup #1 -> Deploy App -> Publish Rules.)*
4. **Deploy App Code (`main` -> Vercel)**:
   - Merge `feat/meetings-and-habit-polish` into `main` only after reviewing diff, push to GitHub, and verify Vercel deployment succeeds with live Firebase env vars (`NEXT_PUBLIC_USE_EMULATOR` **not** set to `true` in production).
5. **Publish Updated `firestore.rules`**:
   ```powershell
   firebase deploy --only firestore:rules
   ```
   Enables validated rules for `meetings/`, `meetingSettings/`, two-way `tasks/`, `calendarEvents/` (`isFromGmail`, `eventType`, `reminderMinutes`), `calendarMeta/` (`canWrite`), `projects/`, `expenses/`, `expenseRecurrences/`, `expenseSettings/`, extended `dayNotes/`, updated `habits/` & `goals/`, and `achievements/`, while maintaining `allow delete: if false` on `habitLogs`, `projects`, `yearSummaries`, `weeklyReviews`, and `logs`.
6. **Production Smoke Check**:
   - Sign in as `alansahai123@gmail.com`, reconnect Google Calendar once in Settings (`Two-Way Push Active`), verify Portfolio shows no private module data or habit Delete buttons, test creating a Calendar Event / Annual Birthday / GCal-synced Planner Task, verify Gmail/ticket events render with badges, and confirm Habit counter edits and Meetings `.png`/`.pdf` exports.

### Non-Destructive Rollback Procedure
1. **Take Backup Snapshot Before Reverting**: Run `node scripts/export-backup.mjs` so no newly created `meetings`, `meetingSettings`, `projects`, `expenses`, `dayNotes`, `achievements`, or `habitLogs` are lost.
2. **Never Delete `habitLogs/`, `meetings/`, `projects/`, `expenses/`, `dayNotes/`, or `achievements/`**: Rollback of app/rules leaves stored documents intact.
3. **Revert App & Rules**:
   - Promote the previous stable Vercel deployment and restore the previous `firestore.rules` revision if needed (note: if rolling all the way back to V1 before `habitLogs/`, also run `node scripts/rollback-habitlogs-to-logs.mjs` without deleting `habitLogs/`).
