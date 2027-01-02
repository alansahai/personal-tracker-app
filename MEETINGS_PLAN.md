# Feature Plan — Meeting Notes & Minutes of Meeting (MoM) Tracker

Status: **Planned (awaiting approval before implementation)**  
Target Branch: New feature branch off `main` (current UI fix baseline committed)  
Scope: Private, owner-only (`alansahai123@gmail.com`) module — never shown on signed-out views or `DashboardView` (`Portfolio`).

---

## 1. Goals & Use Cases

Build a fast, mobile-first (`360px`) **Meeting Notes (MoM) Tracker** tailored to three primary contexts — **Church**, **College**, and **Office** (plus `Other`) — so you can:
1. Capture live structured minutes during a meeting with offline-safe autosave and optional quick-start templates per category.
2. Turn meeting action items into real **Planner Tasks** (`PlannerTask`) with a single tap so deadlines flow automatically into `TaskPlannerView`, `NotificationBar`, `TodayView`, and `.ics` exports.
3. Export polished **Minutes of Meeting (MoM)** reports directly as an **Image (`.png`)** or **PDF (`.pdf`)** styled **identically to the application's GitHub-profile UI** (Dark/Light mode and active Green/Blue/Amber palette) for instant sharing in official Church, College, or Office groups.

---

## 2. Data Model, Validation & Privacy

### New Types (`src/types/tracker.ts`)
- `MeetingCategory`: `"church" | "college" | "office" | "other"`
- `MeetingActionItem`:
  - `id: string`
  - `text: string` (`1..300` chars)
  - `assignee?: string` (`0..80` chars — e.g., member name or `"Me"`)
  - `dueDate?: string` (`YYYY-MM-DD`, optional)
  - `completed: boolean`
  - `linkedTaskId?: string` (set when pushed to `users/{uid}/tasks` so duplicate pushes are prevented and status can be checked)
- `MeetingNote`:
  - `id: string`
  - `schemaVersion: number` (`CURRENT_SCHEMA_VERSION`)
  - `title: string` (`1..160` chars)
  - `category: MeetingCategory`
  - `groupName?: string` (optional subtitle shown on exported MoM card, e.g., `"Youth Committee"`, `"Final Year Project Team"`, `"Platform Team Sync"`)
  - `date: string` (`YYYY-MM-DD` local date via `toLocalDateKey`)
  - `startTime?: string` (`HH:MM`, 24h)
  - `endTime?: string` (`HH:MM`, 24h)
  - `location?: string` (`0..140` chars)
  - `attendees: string[]` (`<= 50` entries)
  - `agenda: string` (`0..4000` chars)
  - `minutes: string` (`0..25000` chars — main live discussion notes)
  - `decisions: string[]` (`<= 50` resolution bullets)
  - `actionItems: MeetingActionItem[]` (`<= 60` items)
  - `tags: string[]` (`<= 15` tags)
  - `projectId?: string | null` (optional link to an existing `Project`)
  - `goalId?: string | null` (optional link to an existing `Goal`)
  - `calendarEventId?: string | null` (optional reference if pre-filled from synced Google Calendar events)
  - `archived: boolean`
  - `archivedAt: string | null` (`YYYY-MM-DD | null`)
  - `createdAt: string`
  - `updatedAt: string`

### Zod Schemas, Firestore Rules & Backup Compatibility
- **`src/lib/schemas.ts`**:
  - Add strict `meetingCategorySchema`, `meetingActionItemSchema`, `meetingNoteSchema`, and resilient `normalizeMeetingNote` helper matching `normalizeProject` / `normalizeDayNote`.
  - Add `meetings: z.array(meetingNoteSchema).optional().default([])` to `backupFileSchema` so older JSON backups without `meetings` continue to validate and import without errors.
- **`firestore.rules`**:
  - Add explicit owner-only rules under `match /users/{userId}/meetings/{meetingId}`:
    - `allow read: if isOwner(userId);`
    - `allow create, update: if isOwner(userId) && isValidMeetingNote(request.resource.data);`
    - `allow delete: if false;` (archive-only lifecycle consistent with `habits` and `projects` so official meeting minutes are never accidentally erased; archived items can always be unarchived).
  - Validate `category in ['church', 'college', 'office', 'other']`, valid `date` pattern `^\d{4}-\d{2}-\d{2}$`, optional `HH:MM` time bounds, string length ceilings, boolean `archived`, and zero unexpected file/attachment keys.
  - Add rule verification tests in `tests/emulator.rules.test.ts`.
- **`src/lib/backup.ts` & `scripts/export-backup.mjs`**:
  - Include `users/{uid}/meetings` in paginated JSON backup exports and batched backup restores.

---

## 3. Navigation, Live Note-Taking UX & App Integrations

### Navigation (`src/types/tracker.ts`, `src/app/page.tsx`, `src/components/CommandPalette.tsx`)
- Extend `AppTabId` with `"meetings"`.
- Keep the `360px` mobile bottom navigation uncluttered (`5` slots: `Today`, `Portfolio`, `Habits`, `Planner`, `More`) and place **Meetings** inside the `More` sheet, tablet overflow menu, desktop header navigation, and `CommandPalette` (`Quick Add: New Meeting Note`, `Navigate: Meetings`).
- Keep `Meetings` completely isolated from `DashboardView` (`Portfolio`) and `AuthGate` signed-out states.

### Domain Helpers (`src/lib/meetings.ts`)
- Category visual badges & pre-filled note templates (`CHURCH`, `COLLEGE`, `OFFICE`, `OTHER`):
  - **Church**: Suggested prompt structure (`Opening / Prayer Note`, `Ministry & Event Updates`, `Decisions & Approvals`, `Assigned Next Steps`).
  - **College**: Suggested prompt structure (`Course / Club / Committee`, `Faculty & Peers Present`, `Topic / Lecture / Event Notes`, `Deliverables & Deadlines`).
  - **Office**: Suggested prompt structure (`Sprint / Client / Review Context`, `Attendees`, `Discussion Summary`, `Decisions`, `Action Items & ETAs`).
- Multi-field search & filter helper (`category`, `status: active | archived`, year/month selector, tags, full-text across title/group/minutes/agenda/decisions/attendees).
- Markdown / plain-text summary formatter (`formatMeetingAsMarkdown`) for quick clipboard paste alongside visual exports.

### Workspace UI (`src/components/MeetingsView.tsx`)
1. **Top `PageBanner`**: `"Meeting Notes & MoM"` + `+ New Meeting` + `"From Calendar Event"` quick-start option.
2. **Pre-fill from Google Calendar Sync**:
   - Reads already-synced `calendarEvents` from `useTracker()` and lets you start a meeting note with one tap from today's/upcoming Google Calendar events (auto-filling title, date, start/end time, location, and `calendarEventId` with zero extra API calls).
3. **360px Mobile-First Editor Layout**:
   - **List -> Focus Editor** on `< 768px` mobile (with a crisp `< Back to Meetings` bar) and split **List | Editor** layout on desktop.
   - **Live Meeting Controls**:
     - Sticky status header with `850ms` debounced autosave indicator (`Saving...` / `Autosaved`, reusing the `DiaryView` flush-on-unmount/blur pattern so quick app switching never drops notes) + optional client-only **Elapsed Meeting Timer** (`Start / End Now` stamps `startTime`/`endTime`).
     - Tabbed / collapsible mobile sections (`Overview & Attendees`, `Agenda & Minutes`, `Decisions & Action Items`) so taking notes on a `360px` phone requires minimal scrolling.
     - **One-Tap "Push to Planner"**: On any action item row, click `Add to Planner` to create a `PlannerTask` via existing `addTask` (inheriting optional `projectId`, `dueDate`, and priority), saving `linkedTaskId` on the action item so it shows a `Synced to Planner` badge instead of creating duplicates.
     - Link optional `Project` (`projects`) and `Goal` (`goals`).

---

## 4. App-UI Styled Export System (Image `.png` & PDF `.pdf`)

Because official Church/College/Office groups frequently share meeting summaries over WhatsApp, Slack, or Email, the export button opens a dedicated **`MeetingExportModal`** showing a live preview card styled identically to the application UI.

### Live Share Preview & Customization (`src/components/MeetingExportModal.tsx`)
- Renders an authentic GitHub-profile / Tracker **MoM Share Card** showing:
  - **App Header Strip**: Tracker emblem badge, group/organization title (e.g., `Church Youth Committee` or `Office Sprint Sync`), owner attribution (`Minutes by Alan S · @alansahai`), date/time/location pill bar, and category tag.
  - **Structured MoM Sections**:
    - Attendees list (chip strip)
    - Agenda summary
    - Discussion Minutes (formatted cleanly into readable paragraphs and bullets)
    - Highlighted **Decisions** box (accent-bordered callout using the active theme tone)
    - **Action Items** table/checklist with status (`[ ]` / `[x]`), assignee pill, and due date
  - **App Footer Bar**: Timestamp + `"Generated with Alan · Tracker"` subtle monospace signature matching `.font-mono-num`.
- **User Controls Before Downloading**:
  - **Format Choice**: `Download Image (.png)` | `Download PDF (.pdf)` | `Share Sheet` (mobile `navigator.share` when supported) | `Copy Text`.
  - **Theme Fidelity Toggle**:
    - `Match Current App Theme` (default — reads active Light/Dark mode + active `--accent-primary` / palette tokens from `src/app/globals.css`)
    - Quick switch between `GitHub Dark Card` and `Clean Light Card` (handy if an official office/college recipient prefers printing on white paper).
  - **Privacy / Detail Redaction Toggles**:
    - Show/hide `Attendees`
    - Show/hide `Discussion Minutes` (allows exporting an executive summary with only Decisions + Action Items)
    - Show/hide `Tags` & `Action Assignees`

### Technical Strategy (Zero Paid Services, Compatible with Tailwind CSS v4 `light-dark()`)
`src/app/globals.css` uses Tailwind v4 + CSS `light-dark(...)` custom properties. Legacy DOM screenshot packages such as `html2canvas` frequently fail or produce blank fills when parsing `light-dark(...)` and modern color functions. Therefore, the recommended zero-failure renderer (`src/lib/meetingExport.ts`) is:

1. **Image Export (`.png`) — Pure High-DPI HTML5 `<canvas>` App-Card Renderer (Zero New Dependencies)**:
   - Reads live computed palette values (`--bg-canvas`, `--bg-surface`, `--bg-subtle`, `--border-default`, `--border-muted`, `--text-primary`, `--text-secondary`, `--accent-primary`, semantic tones) via `getComputedStyle(document.documentElement)` (or explicit light/dark palette presets matching `globals.css` when toggled).
   - Performs deterministic text wrapping, variable card heights (never truncates long Church/College/Office notes!), crisp GitHub-style rounded borders, subtle grid/badge chrome matching the app UI, and renders at **2.5x–3x Retina DPI**.
   - Exports cleanly via `canvas.toBlob("image/png")` + `triggerFileDownload` (and `File` share via `navigator.share` on mobile PWA).
   - **Pros**: Works 100% offline, zero CORS/CSS parser bugs on iOS Safari / Android Chrome / Desktop, instant pixel-exact App UI match.

2. **PDF Export (`.pdf`) — Two Client-Side Options for Your Preference**:
   - **Option A — Zero-Dependency Direct Multi-Page `.pdf` + Styled `@media print` Sheet (Recommended)**:
     - Renders the high-DPI (3x) App-UI MoM pages on `<canvas>`, cleanly paginates long meetings across A4 sheets with matching Dark or Light canvas margins (no stark white page gaps when Dark UI is chosen), and packs the JPEG/PNG page streams into a valid multi-page PDF binary in ~120 lines of pure TypeScript with **zero third-party libraries**.
     - Paired with an optional `"Print / Vector PDF"` button using a dedicated `@media print` stylesheet (`print-color-adjust: exact`) for users on desktop who want browser-selectable vector text.
   - **Option B — Add `jspdf` Dependency**:
     - Installs `jspdf` (dynamically imported only when exporting PDF) to emit selectable vector text inside the downloadable `.pdf` using canvas-matched box geometry (requires handling non-ASCII/emoji fallback cleanly).

---

## 5. Implementation Phases & Verification Plan

1. **Phase A — Schema, Rules & Pure Domain (`src/types/tracker.ts`, `src/lib/schemas.ts`, `src/lib/meetings.ts`, `src/lib/backup.ts`, `firestore.rules`)**:
   - Types, Zod validation, category templates, backward-compatible backup export/import, archive-only Firestore rules, unit tests (`tests/meetings.test.ts` + `tests/schemas-backup-migration.test.ts`), and emulator rules tests (`tests/emulator.rules.test.ts`).
2. **Phase B — Context, Sync & Planner Integration (`src/context/TrackerContext.tsx`)**:
   - Real-time `onSnapshot` listener on `users/{uid}/meetings`, debounced `saveMeetingNote` / `archiveMeetingNote` / `unarchiveMeetingNote`, and atomic `pushMeetingActionItemToTask` linking action items to `PlannerTask`.
3. **Phase C — Meetings Workspace UI (`src/components/MeetingsView.tsx`, `src/app/page.tsx`, `src/components/CommandPalette.tsx`)**:
   - Mobile-first `360px` editor, Church/College/Office quick templates, Google Calendar pre-fill picker, autosave + elapsed timer, action item -> Planner sync, accessible keyboard navigation, and dark/light + 3 accent themes.
4. **Phase D — App-UI Image (`.png`) & PDF (`.pdf`) Export (`src/lib/meetingExport.ts`, `src/components/MeetingExportModal.tsx`)**:
   - High-DPI Canvas card renderer mirroring the exact App UI, live interactive preview modal with privacy/theme toggles, `.png` download + Web Share API, and direct `.pdf` download.
   - Unit tests for export pagination / layout measurement helpers (`tests/meeting-export.test.ts`).
5. **Phase E — Verification**:
   - Run `npm run lint`, `npm exec tsc -- --noEmit`, `npm test`, `npm run test:emulator` (local), emulator `npm run build`, and headless browser verification at both `360x800` and `1280x800` across dark/light themes, including inspecting generated PNG/PDF export outputs.

---

## 6. Decisions to Confirm Before Coding

1. **PDF Strategy**: Proceed with **Option A (Zero-new-dependency direct multi-page App-UI `.pdf` download + `@media print` vector option)**, or would you prefer **Option B (install `jspdf` for selectable vector PDF text)**?
2. **Deletion vs Archive Policy**: Keep **archive-only** (`allow delete: if false;` in `firestore.rules`, matching Habits and Projects so official minutes are never lost) with an Archived filter & Unarchive button?
3. **Default Category Presets**: Are **Church**, **College**, **Office**, and **Other** the exact 4 categories you want (with optional sub-group label like `"Youth Fellowship"` or `"CSE Dept"`)?
