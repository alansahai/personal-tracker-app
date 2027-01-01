# Engineering Report — Alan S · 2027 Personal Tracker & Personal OS Modules

Branch: `feat/personal-os-modules` (branched from `main` `fb6c36a`)  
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

## 2. Partly Done & Not Run Items

- **Emulator Security Rules Suite (`npm run test:emulator`) — `NOT RUN ON NEW BRANCH (SANDBOX BLOCKED)`**:
  - [tests/emulator.rules.test.ts](tests/emulator.rules.test.ts) was updated with rule tests for `projects`, `expenses`, `expenseRecurrences`, `expenseSettings`, extended `dayNotes`, `achievements`, and updated backup assertions.
  - Because the agent sandbox enforces `http_proxy` / `https_proxy`, Node gRPC calls to `127.0.0.1:8080` fail inside the sandbox (`Code: 14 UNAVAILABLE`). See [BLOCKED.md](file:///d:/SRIT/ALAN%27S%20PERSONAL%20TRACKER/BLOCKED.md). Must be run locally before publishing `firestore.rules`.
- **Web Push Scheduler**: Intentionally not implemented (`docs/web-push-options.md` documents free scheduling options only).
- **Live Push / Merge / Deploy / Rules Publish**: Intentionally not executed per hard safety rules.

---

## 3. Latest Verification Results (Executed After Final Edits on `feat/personal-os-modules`)

*(Exact results from final verification run on `feat/personal-os-modules`:)*
- **Lint (`npm run lint`)**: Passed (`eslint .`, `0` errors / `0` warnings).
- **Type Check (`npm exec tsc -- --noEmit`)**: Passed (`0` errors).
- **Unit & Integration Tests (`npm test`)**: **10 test files passed, 47 tests passed (`0` failed, `0` skipped)**:
  - `tests/dates.test.ts` (`9` tests)
  - `tests/scoring.test.ts` (`7` tests)
  - `tests/schemas-backup-migration.test.ts` (`8` tests — includes Projects, Expenses, Diary, Achievements & legacy backup backward compatibility)
  - `tests/focus-timer.test.ts` (`1` test)
  - `tests/goals.test.ts` (`6` tests — includes linked projects)
  - `tests/insights.test.ts` (`2` tests)
  - `tests/ics.test.ts` (`3` tests — includes `.ics` `VALARM` reminders)
  - `tests/expenses.test.ts` (`4` tests)
  - `tests/diary.test.ts` (`4` tests)
  - `tests/achievements.test.ts` (`3` tests)
- **Production Build (`npm run build` with `NEXT_PUBLIC_USE_EMULATOR=true`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-personal-tracker`)**: Passed (`✓ Compiled successfully`, `✓ Generating static pages (4/4)`).
- **Browser QA Against Local Firebase Auth + Firestore Emulators (`http://127.0.0.1:3100/`, `demo-personal-tracker`)**:
  - Verified signed-out privacy, verified Google Auth Emulator login (`alansahai123@gmail.com`), Portfolio isolation (after UI polish hiding project-linked tasks on Portfolio and deduplicating project badge in TodayView), Command Palette actions, interactive flows across Projects/Expenses/Diary/Vault, Dark & Light modes + all 3 accent palettes (`1280x800`), and `360x800` mobile layout checks (`0` overflow elements via DOM bounding boxes and screenshots, `0` uncaught JS/page errors).

---

## 4. Manual Steps for You

1. **Run Firestore Emulator Rules Suite Locally Outside Sandbox**:
   ```powershell
   npm run test:emulator
   ```
   Confirm `tests/emulator.rules.test.ts` passes all cases on your Windows terminal before publishing rules.
2. **Verify Firebase Auth Console Settings**:
   - Ensure **Email/Password** provider is disabled and **Google** sign-in + authorized domain `alan-personal-tracker-app.vercel.app` remain active.
3. **Review Branch Commits Before Merging / Pushing**:
   ```powershell
   git log --oneline main..feat/personal-os-modules
   ```

---

## 5. Production Deployment & Rollback Order

Follow this exact sequence when deploying updates from `feat/personal-os-modules`:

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
   - Merge `feat/personal-os-modules` into `main` only after reviewing diff, push to GitHub, and verify Vercel deployment succeeds with live Firebase env vars (`NEXT_PUBLIC_USE_EMULATOR` **not** set to `true` in production).
5. **Publish Updated `firestore.rules`**:
   ```powershell
   firebase deploy --only firestore:rules
   ```
   Enables validated rules for `projects/`, `expenses/`, `expenseRecurrences/`, `expenseSettings/`, extended `dayNotes/`, updated `tasks/` & `goals/`, and `achievements/`, while maintaining `allow delete: if false` on `habits`, `habitLogs`, `projects`, `yearSummaries`, `weeklyReviews`, and `logs`.
6. **Production Smoke Check**:
   - Sign in as `alansahai123@gmail.com`, verify Portfolio shows no private module data, and create/reload a test entry in Projects, Expenses, Diary, and Vault.

### Non-Destructive Rollback Procedure
1. **Take Backup Snapshot Before Reverting**: Run `node scripts/export-backup.mjs` so no newly created `projects`, `expenses`, `dayNotes`, `achievements`, or `habitLogs` are lost.
2. **Never Delete `habitLogs/`, `projects/`, `expenses/`, `dayNotes/`, or `achievements/`**: Rollback of app/rules leaves stored documents intact.
3. **Revert App & Rules**:
   - Promote the previous stable Vercel deployment and restore the previous `firestore.rules` revision if needed (note: if rolling all the way back to V1 before `habitLogs/`, also run `node scripts/rollback-habitlogs-to-logs.mjs` without deleting `habitLogs/`).
