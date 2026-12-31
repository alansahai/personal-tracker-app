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

