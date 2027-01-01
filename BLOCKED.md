# Blocked & Partial Items (`BLOCKED.md`)

## 1. Firestore Emulator Test Suite on `feat/personal-os-modules` (`npm run test:emulator`)
- **Status**: `BLOCKED IN AGENT SANDBOX (NEEDS LOCAL VERIFICATION BEFORE MERGE)`
- **Prior Baseline Result (on `feat/phase-1-data-integrity`)**: Passed locally with Eclipse Temurin JDK `25.0.5.1` (`Test Files 1 passed (1), Tests 6 passed (6)` in [tests/emulator.rules.test.ts](tests/emulator.rules.test.ts), `3.07s`, exit code `0`).
- **Current Blocker on `feat/personal-os-modules`**:
  - [tests/emulator.rules.test.ts](tests/emulator.rules.test.ts) was extended to test owner-only rules, field validation, delete blocks, and strict rejects for the 4 new modules (`projects/`, `expenses/`, `expenseRecurrences/`, `expenseSettings/`, extended `dayNotes/`, and `achievements/`), plus updated backup restore assertions.
  - Inside the agent execution sandbox, `npm run test:emulator` fails with `@firebase/firestore: GrpcConnection ... Code: 14 UNAVAILABLE` (`Failed to connect to 127.0.0.1:8080 through proxy 127.0.0.1:<port> with status 400`) because the sandbox environment enforces `http_proxy` / `https_proxy` variables that intercept Node `@grpc/grpc-js` connections to loopback `127.0.0.1:8080`. Per security/environment rules, proxy settings were not bypassed or altered.
- **Required Action Before Production Rules Publish**: Run `npm run test:emulator` locally in your standard Windows terminal (`D:\SRIT\ALAN'S PERSONAL TRACKER`) where JDK 25+ is installed and confirm all emulator tests pass.

## 2. Live Browser Verification Against Local Auth + Firestore Emulators
- **Status**: `PASSED (UNBLOCKED VIA LOCALHOST HTTP/WEBCHANNEL)`
- **Scope Verified** (`http://127.0.0.1:3100/` with `NEXT_PUBLIC_USE_EMULATOR=true` and `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-personal-tracker` against `127.0.0.1:9099` Auth Emulator and `127.0.0.1:8080` Firestore Emulator):
  - Signed-out landing gate (`0` leaked data, `0` uncaught JS errors).
  - Verified Google Sign-In (`alansahai123@gmail.com`) via Auth Emulator.
  - End-to-end interactive flows for **Projects** (progress notes/blockers, task sync to Planner & Today, Goal links, `.ics` download), **Expenses (INR)** (paise storage, edit + `Undo`, budget warning, non-duplicating recurring rules, CSV export, zero bank/card inputs), **Diary** (prompt, `#focus` tag, autosave + reload persistence, Calendar/List toggle, Search, On This Day, Day Activity), **Achievement Vault** (zero file inputs, filters, Resume Export preview/copy), and **Command Palette** (`Ctrl+K` / mobile Quick actions).
  - Portfolio privacy check: `DashboardView` omits all 4 private modules and filters project-linked tasks out of `Upcoming Deadlines`.
  - Theme & viewport checks: Dark/Light modes and all 3 accent palettes (`GitHub Green`, `Ocean Blue`, `Amber Fire`) on `1280x800` desktop plus `360x800` mobile layout audit (`0` horizontal overflows across mobile views).
- **Automated Verification Note**: Because `page.evaluate` is disabled by the browser QA sandbox, mobile overflow was verified using Playwright DOM `boundingBox()` measurements across root/header/main/interactive elements combined with visual screenshot inspection.
