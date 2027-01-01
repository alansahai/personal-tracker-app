# Feature Implementation Plan — Personal OS Modules

**Branch**: `feat/personal-os-modules` (created from `main`, which contains merged `feat/phase-1-data-integrity` plus the unified `PageBanner` / `360px` polish, `README.md`, and `.gitignore`)  
**Baseline Check**: `eslint .` (0 errors) and `vitest` (`7` files, `32` tests passed).

---

## Codebase & Architecture Findings
- **Navigation (`src/app/page.tsx`)**: Desktop header holds single-row nav tabs plus `Ctrl+K`; mobile uses a 5-slot fixed bottom bar (`grid-cols-5`) plus header Settings & `Quick`. Expanding to 10 modules directly in one mobile bar would break `360px` fit, so mobile (`< 768px`) will keep 5 clean bottom tabs (`Today`, `Portfolio`, `Habits`, `Planner`, `More`) where `More` opens a tidy sheet with `Projects`, `Expenses`, `Diary`, `Goals`, `Vault`, and `Settings`, while desktop (`>= 768px` / `>= 1280px`) gives each view clean access without crowding.
- **Public Visibility (`src/components/AuthGate.tsx`, `src/components/DashboardView.tsx`)**: Every route in `src/app/` is wrapped in `AuthGate`. Even behind auth, `DashboardView` (the GitHub-style Portfolio) stays focused strictly on Habits & summary deadlines—none of Projects, Expenses, Diary, or Vault are added to `DashboardView`.
- **Single-Source Tasks & Reminders (`PlannerTask`, `src/lib/ics.ts`, `src/components/NotificationBar.tsx`)**: Extending `PlannerTask` with optional `projectId`, `isReminder`, and `reminderMinutesBefore` stores project tasks and reminders once in `users/{uid}/tasks` so `TodayView`, `NotificationBar`, `TaskPlannerView`, `ProjectsView`, and RFC 5545 `.ics` export (`BEGIN:VALARM`) stay automatically in sync.
- **Extended Daily Journal (`DayNote`)**: `users/{uid}/dayNotes/{YYYY-MM-DD}` is currently year-scoped in `TrackerContext.tsx` and capped at `1000` chars in `firestore.rules`. Subscribing to `dayNotes` across years enables multi-year search and **On This Day**, raising `note` max length to `25000`, adding optional `title`, `tags`, and `prompt`, and updating `saveDayNote` so quick edits from `TodayView` or `ContributionHeatmap` never overwrite Diary fields.
- **Backups & Migration (`src/lib/backup.ts`, `scripts/export-backup.mjs`, `src/lib/schemas.ts`)**: New backup fields are strictly optional in `backupFileSchema` so older V1/V2 backups import identically, while V2 exports include all new collections.

---

## Phased Build Order (One Feature & Commit at a Time)

### 1. Project Log (`projects` + `PlannerTask.projectId` + `Goal.linkedProjectIds`)
- **Data & Rules**: Add `Project` (`status`, `startDate`, `deadline`, `links`, dated `notes` with `blocker`, `archived`/`archivedAt`, `delete: false`) in `users/{uid}/projects`. Extend `PlannerTask` (`projectId`, `isReminder`, `reminderMinutesBefore`) and `Goal` (`linkedProjectIds`).
- **Sync & Export**: Project to-dos/reminders display in both project timelines and personal planner/Today/NotificationBar; `generateTasksIcs` emits `VALARM` display alarms when reminder fields are set; `computeGoalProgress` incorporates linked project status/tasks.
- **UI & Palette**: Build `src/components/ProjectsView.tsx` (status filters, archive/restore, unified project timeline, quick note + blocker, project task/reminder form) and add `CommandPalette` actions.
- **Verification**: Zod + `.ics` + `goals` + Firestore emulator rule tests (`projects` no-delete, task/goal extensions). Commit on green.

### 2. Expense Log (`expenses`, `expenseRecurrences`, `expenseSettings`)
- **Data & Rules**: Store spending strictly in integer paise (`amountPaise`), `paymentMethod` restricted strictly to `upi | cash | card` (never card/account numbers), editable categories + monthly/category budgets in `expenseSettings/config`, and recurring templates in `expenseRecurrences`. Deterministic doc IDs + processed marker prevent duplicate recurring entries across reloads/devices.
- **Analytics & Export**: Pure INR paise parser/formatter (`src/lib/expenses.ts`), budget threshold warnings (`>= 80%`, `>= 100%`), pure SVG/CSS monthly charts (daily bar + category breakdown), filters, UndoToast edit/delete recovery, and RFC-4180 CSV export.
- **UI & Palette**: Build `src/components/ExpensesView.tsx` + `CommandPalette` quick add & navigation.
- **Verification**: Unit tests (integer paise math, recurring deduplication, budget warnings, CSV export) + emulator rules tests. Commit on green.

### 3. Diary (`dayNotes` Extended + Own `Diary` Tab)
- **Data & Rules**: Extend `DayNote` (`title`, long `note <= 25000`, `tags`, `prompt`) in `src/lib/schemas.ts`, `firestore.rules`, and `TrackerContext.tsx`; keep existing `DailyJournalEditor` entries intact and non-destructive.
- **UI & Utilities**: Pure helpers (`src/lib/diary.ts`) for prompts, search, calendar grid, and `"On This Day"` across prior years. Build `src/components/DiaryView.tsx` with debounced autosave, calendar/list switch, search & tag filters, and side-by-side completed habits + completed tasks for the selected date (responsive down to `360px`). Add `CommandPalette` quick navigation.
- **Verification**: Unit tests (`diary.ts` On This Day, tag/search filters, non-destructive schema normalization) + emulator rules tests (`25000` char notes, tags/prompt). Commit on green.

### 4. Achievement Vault (`achievements`)
- **Data & Rules**: Add `Achievement` (`title`, `type`: `certificate | patent | hackathon | event | other`, `date`, `issuer`, `description`, `tags`, optional `links` — zero file uploads) in `users/{uid}/achievements`. Add strict Zod schemas, Firestore rules, JSON backup/import, and UndoToast deletion recovery.
- **UI & Export**: Build `src/components/VaultView.tsx` with type/tag/year/text search filters and `src/lib/achievements.ts` resume-ready text formatter + clipboard copy / `.txt` export + `CommandPalette` quick add.
- **Verification**: Unit tests + emulator rules tests. Commit on green.

---

## Final Verification & Reporting
1. Run `npm run lint`, `npm exec tsc -- --noEmit`, `npm test`, `npm run test:emulator`, and `npm run build` (demo emulator env).
2. Boot local Auth + Firestore Emulators + production server (`demo-personal-tracker`) and visually verify all 4 new views + mobile `360x800` / desktop `1280x800` dark & light modes in browser.
3. Update `REPORT.md` with done, partly done, not run, manual steps, and cutover/rollback order.
