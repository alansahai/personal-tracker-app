# Architecture & Product Decisions (`DECISIONS.md`)

1. **Google-Only Verified Authentication (`alansahai123@gmail.com`)**
   - Choice: Removed Email/Password sign-in and enforced `request.auth.token.email_verified == true` in `firestore.rules` plus `emailVerified === true` on the client.
   - Reversibility: Reversible by enabling another Firebase Auth provider and updating `AuthGate.tsx` / `firestore.rules`.

2. **Flat `habitLogs/{YYYY-MM-DD}__{habitId}` Model with Derived Completion**
   - Choice: Store numeric `value`, `habitType`, `minTargetSnapshot`, and `stretchTargetSnapshot` on each per-habit-per-day document. Do **not** store an independent `completed` boolean in `habitLogs/`.
   - Why: Allows atomic concurrent `increment(delta)` updates across devices without `completed` drifting out of sync with `value`, and locks historical scores to the targets that were active when logged.

3. **Legacy `logs/` Read-Only Preservation**
   - Choice: Never delete `users/{uid}/logs/{YYYY-MM-DD}`. Freeze writes in `firestore.rules`, bust the old service worker (`alan-tracker-v2` + `controllerchange` reload), and provide `scripts/rollback-habitlogs-to-logs.mjs` to copy post-cutover `habitLogs/` back into `logs/` if rollback is ever needed.

4. **Safe Active-Date Window `[startDate, archivedAt)`**
   - Choice: Habits count toward a calendar date `D` iff `D >= habit.startDate && (habit.archivedAt === null || D < habit.archivedAt)`.
   - Reversibility: `startDate` is editable per habit and archived habits can be restored (`archived: false, archivedAt: null`).

5. **Zero-Cost Client Architecture & Free Web Push Documentation Only**
   - Choice: Keep all scoring, weekly insights, `.ics` export, focus timer persistence (`localStorage` + Firestore habit logging), and schedule calculations purely client-side. Document free Web Push options in `docs/web-push-options.md` without deploying a paid push backend.

6. **Emulator Isolation During Local Tests**
   - Choice: `src/lib/firebase.ts` activates `demo-personal-tracker` + `connectAuthEmulator`/`connectFirestoreEmulator` whenever `NEXT_PUBLIC_USE_EMULATOR=true` so local dev/browser tests never touch the live Firebase project.

7. **Year-Scoped `habitLogs` Queries & `yearSummaries` Rollups (Phase 2)**
   - Choice: Subscribe to `habitLogs` bounded by `[${selectedYear - 1}-12-01, ${selectedYear}-12-31]` and cache multi-year rollups in `users/{uid}/yearSummaries/{year}`.
   - Why: Caps annual Firestore reads to ~13 months per active session while preserving cross-New-Year streak calculation and multi-year history summaries.

8. **Rest Days, Schedules, & Bounded Recovery (Phase 3)**
   - Choice: Store explicit `restDays/{YYYY-MM-DD}` docs with a soft cap of `MAX_REST_DAYS_PER_MONTH = 2`, and support `daily | weekdays | weekly_count` schedules on each `Habit`. Rest days preserve streaks without requiring habit completions.
   - Reversibility: Rest days are individually toggleable/deletable; schedules default cleanly to `daily` when omitted.

9. **Focus Timer Persistence via `localStorage` (Phase 4)**
   - Choice: Store only active focus session timestamps (`startedAtMs`, `targetEndMs`, `pausedRemainingMs`, target metadata) in `localStorage` (`alan_tracker_focus_timer_v1`) rather than polling or writing every second to Firestore, writing to Firestore only when the user logs/completes the session.
   - Why: Zero extra Firestore writes during focus work while surviving refreshes, mobile backgrounding, and app switching via wall-clock subtraction.

10. **Goals, Weekly Reviews, & Daily Journal Collections (Phase 4)**
    - Choice: Store `goals/{goalId}`, `weeklyReviews/{YYYY-Www}`, and `dayNotes/{YYYY-MM-DD}` under `users/{uid}` with strict Zod normalizers and explicit per-collection security rules (no recursive `{document=**}`).
    - Why: Keeps insights, milestones, pacing (`on track` / `behind`), and journaling isolated, schema-validated, and exportable without touching legacy collections or adding paid services.

11. **RFC 5545 `.ics` Calendar Export & Native/Fallback PWA Install (Phase 4)**
    - Choice: Generate valid `.ics` feeds client-side from active `PlannerTask` items with CRLF line folding and exclusive all-day `DTEND` bounds; register a global `beforeinstallprompt` listener on app shell boot plus cross-browser Android/iOS install guidance when native prompt isn't surfaced.

12. **Uncluttered 360px Navigation & Portfolio Privacy Isolation (Personal OS Modules)**
    - Choice: Keep the mobile bottom bar focused on 4 primary destinations (`Today`, `Portfolio`, `Habits`, `Planner`) plus a compact `More` sheet (`Projects`, `Expenses`, `Diary`, `Vault`, `Goals`, `Settings`), while desktop exposes compact tab pills and `CommandPalette` (`Ctrl/Cmd+K`) provides instant jump & quick-add actions. Exclude all 4 new modules and project-linked `PlannerTask` items (`!t.projectId`) from signed-out UI and `DashboardView` (`Portfolio`).
    - Why: Avoids horizontal overflow or cramped tabs on `360px` screens while keeping public-style Portfolio views strictly free of personal project/financial/diary/achievement data.

13. **Single-Source Project Tasks (`PlannerTask.projectId`) & Archive-Only Projects (Feature 1)**
    - Choice: Store project to-dos and reminders once in `users/{uid}/tasks/{taskId}` using optional `projectId`, `isReminder`, and `reminderMinutesBefore` fields; export `.ics` events with `BEGIN:VALARM` triggers; keep `users/{uid}/projects/{projectId}` archive-only (`allow delete: if false;` in `firestore.rules`).
    - Why: Guarantees one-to-one real-time sync between Project timelines, Personal Planner, NotificationBar, Today urgent tasks, and Goal progress without dual-write drift.

14. **Integer Paise Storage & Deterministic Recurring Expenses (Feature 2)**
    - Choice: Store INR monetary amounts and budgets as integer paise (`amountPaise`, `monthlyBudgetPaise`, per-category budgets) rather than floating-point numbers, explicitly reject card/bank/CVV/IFSC fields in Zod `.strict()` schemas and `firestore.rules`, and materialize due recurring expenses into `expenses/rec_${templateId}__${dateKey}` via idempotent batched writes (`merge: false` only for missing IDs).
    - Why: Prevents floating-point rounding bugs in budgets/charts, enforces sensitive-field privacy at both client validation and Firestore rule levels, and prevents duplicate recurring charges across tabs or re-syncs.

15. **Non-Destructive Diary Extension Over `dayNotes` (Feature 3)**
    - Choice: Extend existing `users/{uid}/dayNotes/{YYYY-MM-DD}` (`title`, `note <= 25000`, `tags <= 15`, `prompt`, `mood`) instead of creating a separate collection, load `dayNotes` across years for Calendar / List / Search / `On This Day`, and make `saveDayNote` preserve `title`, `tags`, and `prompt` when short quick-journal forms (`DailyJournalEditor`) update only `note` and `mood`.
    - Why: Keeps every existing journal entry seamlessly accessible in the full Diary workspace without migration risk or data loss.

16. **Metadata/Links-Only Achievement Vault (Feature 4)**
    - Choice: Store certificates, patents, hackathons, events, and awards in `users/{uid}/achievements/{id}` with validated `http/https` reference URLs only — no file upload inputs (`<input type="file">`) and no binary storage bucket. Provide client-side plain-text resume formatting.
    - Why: Zero storage cost, tiny Firestore backup payloads, fast offline access, and simple resume export.

17. **Habit Counter Edits Anywhere vs. Protected Habit Deletion Separation**
    - Choice: Allow editing habit logs (`value`, `done/not done` status, and notes) for today, yesterday, or any past date directly inside Portfolio (`QuickLogBar` date switcher + `ContributionHeatmap` `"Activity · <date>"` modal), `TodayView`, and `HabitTrackerView` via a shared `<HabitLogEditorModal />`, with **zero delete-habit controls** on everyday/Portfolio views. Allow permanent owner-only habit deletion (`allow delete: if isOwner(userId);`) strictly in the overall `HabitTrackerView` behind a confirmation modal (with `"Archive Instead"` and `UndoToast` restoration), while keeping `habitLogs/` and legacy `logs/` delete-protected.
    - Why: Makes correcting daily counters (e.g., extra GitHub commits yesterday) or logging forgotten days effortless right from Portfolio while eliminating accidental deletions from daily workflows.

18. **Meeting Notes (MoM) Tracker, Persistent Custom Categories & Option A App-UI PNG/PDF Export**
    - Choice: Store structured meeting minutes in `users/{uid}/meetings/{meetingId}` (supporting Archive/Unarchive plus owner-only Delete — instant + `UndoToast` for empty notes, confirmed for non-empty notes) and store customizable categories (`Church`, `College`, `Office`, `Other`, plus user-added groups persisted via `<InlineCategorySelect />`) in `users/{uid}/meetingSettings/config`. Action items push with 1 tap into `users/{uid}/tasks` (`linkedTaskId`) so deadlines sync cleanly without duplication. Generate `.png` and multi-page `.pdf` exports client-side (Option A: high-DPI HTML5 `<canvas>` card renderer reading App UI theme/palette tokens + zero-dependency pure TypeScript PDF 1.4 binary writer + `@media print` sheet).
    - Why: Avoids external screenshot library failures on Tailwind CSS v4 `light-dark()` tokens, requires zero new npm packages or paid APIs, and produces share-ready `.png`/`.pdf` summaries matching the app UI cleanly on mobile and desktop.

19. **Two-Way Google Calendar Sync & Gmail/Gemini/Wallet Event Parsing**
    - Choice: Expand Google Calendar OAuth scope from read-only (`calendar.readonly`) to `calendar.events` + `calendar.calendarlist.readonly` and track `canWrite` in `users/{uid}/calendarMeta/googleCalendar`. Push Planner tasks/deadlines/reminders/recurrences (`POST /api/gcal/task-sync`, linking `googleEventId` + `googleCalendarId`) and direct Events/Annual Birthdays (`POST /api/gcal/events`, `RRULE:FREQ=YEARLY` with `extendedProperties.private.trackerKind = "birthday"` on `"primary"` because third-party API writes to `#contacts@group.v.calendar.google.com` are unsupported) while mirroring every created/updated event back to `users/{uid}/calendarEvents`. Read and badge `eventType: "fromGmail"` items and `reminders.overrides` popup minutes without excluding `fromGmail` in `events.list`. Do not attempt direct Google Wallet pass API reads (Google provides no consumer REST API for Wallet passes; passes and bookings surface via Google Calendar's `"Events from Gmail"` auto-entries).
    - Why: Keeps two-way Planner/Event/Birthday sync strictly server-authenticated, preserves offline Firestore writes on tasks when offline, and requires only a one-time Google Calendar reconnect in Settings to grant `calendar.events` write access.
