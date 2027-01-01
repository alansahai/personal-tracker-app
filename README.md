# Alan S · Habit & Goal Tracker

A private, single-owner Progressive Web App (PWA) for daily habit tracking, deadline planning, focus sessions, and multi-year goal tracking—styled after a GitHub developer profile.

---

## Key Features

### Today Hub & Focus Timer
- **Daily Progress Ring (`src/components/TodayView.tsx`)**: Unified command center displaying due scheduled habits, urgent/overdue deadlines (within 48 hours), bounded Rest Day toggles (`2` per month), and daily check-in reflection.
- **Built-in Focus Timer (`src/lib/focus-timer.ts`, `src/components/FocusTimerBanner.tsx`)**: Launch focus sessions directly from duration (`Minutes`) habits or planner tasks. Persists wall-clock state in `localStorage` across refreshes and app switches and logs completed time directly to Firestore.
- **Daily Journal (`src/components/DailyJournalEditor.tsx`)**: Short daily reflection (`<= 1000` chars) with optional 5-state mood tracking (`great`, `good`, `neutral`, `low`, `tough`), accessible from both Today View and any heatmap square.

### GitHub-Style Habit Portfolio
- **Multi-Year Contribution Heatmap (`src/components/ContributionHeatmap.tsx`)**: 53-week grid with explicit Levels `L0–L4` (plus center stretch dot for `L4` and `R` marker for Rest Days), accessible non-color indicators, keyboard arrow navigation, and a day inspector drawer.
- **5-Second Quick Log (`src/components/QuickLogBar.tsx`)**: One-tap toggles and `+1` increments for today's habits directly from the Portfolio view.
- **Monthly Recap & Weekly Review (`src/components/MonthlyRecapCard.tsx`, `src/components/WeeklyReviewCard.tsx`, `src/lib/insights.ts`)**: Client-computed weekday consistency (`Mon–Sun`), week-over-week trends, unexcused streak breaks, top 28-day bottlenecks, and editable weekly highlights/notes (`weeklyReviews/{YYYY-Www}`).
- **Per-Year Focus & Themes (`src/lib/themes.ts`)**: Dynamic multi-year selector with leap-year handling, per-year motto/focus metadata, and 3 color palettes (`github-green`, `ocean-blue`, `amber-fire`) in dark and light modes.

### Habits, Deadlines & Goals
- **Quantitative Habit Tracker (`src/components/HabitTrackerView.tsx`)**: Supports `Yes/No` (`boolean`), `Count`, and `Minutes` targets with `daily`, `weekdays`, and `weekly_count` (`N` times/week) schedules, active `[startDate, archivedAt)` windows, and protected archiving (habit deletion is blocked in UI and Firestore rules).
- **Task Planner & `.ics` Export (`src/components/TaskPlannerView.tsx`, `src/lib/ics.ts`)**: Priorities, deadlines, tags, recurring tasks (`daily`, `weekdays`, `weekly`, `monthly`), subtasks, deadline snoozing, undo toast (`8s`), in-app urgent notification bar, and RFC 5545 `.ics` calendar export.
- **Annual & Quarterly Goals (`src/lib/goals.ts`, `src/components/GoalsView.tsx`)**: Annual and `Q1–Q4` goals linked to habits, tasks, and interactive milestones with deterministic `%` completion and elapsed-time pacing (`on_track`, `behind`, `completed`, `upcoming`).
- **Command Palette & PWA Install (`src/components/CommandPalette.tsx`, `src/components/PwaInstallButton.tsx`)**: Global `Ctrl/Cmd+K` shortcut and mobile `Quick` button for navigation, quick habit logging, timers, and task/habit creation, plus native/fallback Home Screen PWA installation (`public/manifest.json`, `public/sw.js`).

---

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript 5.7
- **Styling & Icons**: Tailwind CSS v4, Lucide React, `clsx`, `tailwind-merge`
- **Auth & Database**: Firebase v11 — Google Sign-In + Cloud Firestore (with multi-tab `persistentLocalCache` and live sync status in production)
- **Validation & Testing**: Zod v4, Vitest v5, `@firebase/rules-unit-testing`, `firebase-tools`
- **CI**: GitHub Actions (`.github/workflows/ci.yml`) running lint, type check, unit/integration tests, emulator build, and Firestore Security Rules emulator tests

---

## Architecture & Security

All user data is stored under `users/{uid}` in Cloud Firestore (`firestore.rules`) with explicit per-collection match rules (no recursive `{document=**}` wildcard allow rule):

- `users/{uid}` — Profile preferences, active year, per-year motto/focus (`delete: false`)
- `users/{uid}/habits/{habitId}` — Habit definitions, schedules, targets, `startDate`, `archivedAt` (`delete: false`)
- `users/{uid}/habitLogs/{YYYY-MM-DD}__{habitId}` — Atomic per-habit-per-day numeric logs with `minTargetSnapshot` and `stretchTargetSnapshot`; completion is derived deterministically from `value` against snapshots (`delete: false`)
- `users/{uid}/tasks/{taskId}` — Deadline tasks, subtasks, recurrence, and snooze state
- `users/{uid}/goals/{goalId}` — Annual and `Q1–Q4` goals, milestones, and linked habits/tasks
- `users/{uid}/restDays/{YYYY-MM-DD}` — Bounded Rest Days protecting streaks (`MAX_REST_DAYS_PER_MONTH = 2`)
- `users/{uid}/yearSummaries/{year}` — Cached multi-year rollup summaries (`delete: false`)
- `users/{uid}/weeklyReviews/{YYYY-Www}` — Saved weekly reflections (`delete: false`)
- `users/{uid}/dayNotes/{YYYY-MM-DD}` — Daily journal notes and mood ratings
- `users/{uid}/logs/{dateKey}` — Legacy V1 day logs permanently frozen read-only (`create, update, delete: false`)
- `users/{uid}/migrations/{migrationId}` — Idempotent schema migration audit records (`delete: false`)

Access is restricted in both client auth (`src/components/AuthGate.tsx`) and `firestore.rules` to the configured Google owner account with `email_verified == true`.

---

## Getting Started

### Prerequisites
- Node.js 22+
- Java JDK 25+ (required by `firebase-tools` v16 to run the local Firestore/Auth Emulators and `npm run test:emulator`)

### 1. Install Dependencies

```bash
npm install
```

### 2. Environment Variables

Copy `.env.example` to `.env.local` and fill in your Firebase Web App credentials (for production/staging projects):

```env
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=
NEXT_PUBLIC_ALLOWED_EMAIL=alansahai123@gmail.com
```

> **Security Note**: Never commit `.env*`, `keys/`, or `backups/`. All three are ignored in `.gitignore`.

### 3. Run Locally with the Firebase Emulator (Recommended for Dev/Testing)

When `NEXT_PUBLIC_USE_EMULATOR=true`, `src/lib/firebase.ts` connects strictly to local Auth (`127.0.0.1:9099`) and Firestore (`127.0.0.1:8080`) Emulators for project `demo-personal-tracker`, keeping live data untouched.

In terminal 1:

```bash
npx firebase emulators:start --project demo-personal-tracker --only auth,firestore
```

In terminal 2 (PowerShell):

```powershell
$env:NEXT_PUBLIC_USE_EMULATOR="true"
$env:NEXT_PUBLIC_FIREBASE_PROJECT_ID="demo-personal-tracker"
npm run dev
```

Open `http://127.0.0.1:3000` in your browser and sign in using the Auth Emulator UI.

---

## Scripts & Verification

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle (`next build`) |
| `npm start` | Serve production build (`next start`) |
| `npm run lint` | Run ESLint (`eslint .`) |
| `npm exec tsc -- --noEmit` | Run strict TypeScript type check |
| `npm test` | Run Vitest unit & integration suites (`dates`, `scoring`, `schemas-backup-migration`, `focus-timer`, `goals`, `insights`, `ics`) |
| `npm run test:emulator` | Run `tests/emulator.rules.test.ts` inside Firebase Firestore Emulator (requires Java) |

---

## Operations, Backups & Migrations

Maintenance utilities live in `scripts/` alongside Settings UI export/import tools (`src/lib/backup.ts`):

- `scripts/export-backup.mjs` — Paginated read-only JSON export of user data to `backups/`
- `scripts/migrate-v1-to-v2.mjs` — Idempotent V1 (`logs/`) to V2 (`habitLogs/`) migration supporting dry-run preview (`--apply` to execute)
- `scripts/rollback-habitlogs-to-logs.mjs` — Non-destructive script copying post-cutover `habitLogs/` entries back into `logs/` without deleting `habitLogs/`

For full implementation details, test reports, architectural trade-offs, and the production cutover/rollback checklist, see:
- [`REPORT.md`](./REPORT.md)
- [`DECISIONS.md`](./DECISIONS.md)
- [`docs/web-push-options.md`](./docs/web-push-options.md)

---

## Repository Structure

```text
├── .github/workflows/ci.yml   # CI pipeline (lint, typecheck, unit tests, build, emulator rules tests)
├── docs/                      # Web push scheduling trade-off notes
├── public/                    # PWA manifest, app icon, service worker (alan-tracker-v2)
├── scripts/                   # Backup export, V1->V2 migration, and non-destructive rollback scripts
├── src/
│   ├── app/                   # Next.js App Router pages, layout, global styles, error boundaries
│   ├── components/            # UI views (Today, Portfolio, Habits, Planner, Goals, Settings, CommandPalette)
│   ├── context/               # TrackerContext state, Firestore subscriptions, sync status, PWA reload guard
│   ├── lib/                   # Pure scoring, date, schema, backup, migration, timer, goal, insight & .ics logic
│   └── types/                 # Domain interfaces & schema types
├── tests/                     # Vitest unit/integration tests + Firestore security rules emulator tests
├── firebase.json              # Emulator ports & Firestore rules path
└── firestore.rules            # Hardened single-owner schema & access rules
```
