"use client";

import React, { useEffect, useRef, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { HEATMAP_THEMES } from "@/lib/themes";
import {
  exportHabitLogsToCsv,
  exportTasksToCsv,
  exportUserDataReadOnly,
} from "@/lib/backup";
import { exportExpensesToCsv } from "@/lib/expenses";
import { MigrationDryRunReport } from "@/lib/migration";
import { triggerFileDownload as triggerDownload } from "@/lib/download";
import { PwaInstallButton } from "./PwaInstallButton";
import { PageBanner } from "./PageBanner";
import { ColorMode, HeatmapThemeId } from "@/types/tracker";
import {
  Calendar,
  Check,
  Database,
  Download,
  FileSpreadsheet,
  Link2Off,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Play,
  RefreshCw,
  Settings as SettingsIcon,
  Sun,
  Upload,
  User,
} from "lucide-react";

export function SettingsView() {
  const {
    user,
    profile,
    habits,
    habitLogs,
    tasks,
    expenses,
    expenseSettings,
    calendarEvents,
    googleCalendarStatus,
    calendarSyncing,
    connectGoogleCalendar,
    syncGoogleCalendar,
    disconnectGoogleCalendar,
    selectedYear,
    availableYears,
    setSelectedYear,
    yearSummaries,
    saveYearSummary,
    updateProfile,
    signOut,
    runMigrationDryRun,
    applyMigration,
    importBackupJson,
  } = useTracker();

  const [gcalBanner, setGcalBanner] = useState<string | null>(null);
  const [gcalError, setGcalError] = useState<string | null>(null);
  const [connectingGcal, setConnectingGcal] = useState(false);

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [motto, setMotto] = useState(profile.motto);
  const [yearMotto, setYearMotto] = useState("");
  const [yearFocusLabel, setYearFocusLabel] = useState("");
  const [saved, setSaved] = useState(false);
  const [summarySaved, setSummarySaved] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [exportSummary, setExportSummary] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dryRunReport, setDryRunReport] =
    useState<MigrationDryRunReport | null>(null);
  const [migrating, setMigrating] = useState(false);
  const [migrationStatus, setMigrationStatus] = useState<string | null>(null);
  const [migrationError, setMigrationError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setHandle(profile.handle);
    setMotto(profile.motto);
    const meta = profile.yearSettings?.[String(selectedYear)];
    setYearMotto(meta?.motto || "");
    setYearFocusLabel(meta?.focusLabel || `${selectedYear} Focus`);
  }, [
    profile.displayName,
    profile.handle,
    profile.motto,
    profile.yearSettings,
    selectedYear,
  ]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.sessionStorage.getItem("alan_gcal_oauth_result");
      if (!raw) return;
      window.sessionStorage.removeItem("alan_gcal_oauth_result");
      const parsed = JSON.parse(raw) as { gcal?: string; msg?: string };
      if (parsed.gcal === "connected") {
        setGcalBanner(
          "Google Calendar connected! Events and Birthdays are syncing in real time."
        );
        setGcalError(null);
      } else if (parsed.gcal === "denied") {
        setGcalError("Google Calendar consent was cancelled.");
      } else if (parsed.gcal) {
        setGcalError(parsed.msg || "Could not connect Google Calendar.");
      }
    } catch {
      // Ignore invalid session storage payload
    }
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const nextYearSettings = { ...(profile.yearSettings || {}) };
      nextYearSettings[String(selectedYear)] = {
        motto: yearMotto.trim(),
        focusLabel: yearFocusLabel.trim() || `${selectedYear} Focus`,
      };
      await updateProfile({
        displayName: displayName.trim() || "Alan S",
        handle: handle.trim() || "@alansahai",
        motto: motto.trim(),
        yearSettings: nextYearSettings,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      // Global banner shows write error
    }
  };

  const handleExportJson = async () => {
    if (!user) return;
    setExporting(true);
    setExportError(null);
    setExportSummary(null);
    try {
      const payload = await exportUserDataReadOnly(
        user.uid,
        user.email || "alansahai123@gmail.com"
      );
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      triggerDownload(
        `alan-tracker-backup-${stamp}.json`,
        JSON.stringify(payload, null, 2),
        "application/json"
      );
      setExportSummary(
        `Exported ${payload.habits.length} habit(s), ${payload.habitLogs.length} v2 log(s), ${payload.logs.length} legacy day(s), ${payload.tasks.length} task(s), ${payload.projects.length} project(s), ${payload.expenses.length} expense(s), ${payload.achievements.length} achievement(s), ${payload.calendarEvents.length} calendar event(s), ${payload.goals.length} goal(s), and ${payload.dayNotes.length} journal note(s).`
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Failed to export backup."
      );
    } finally {
      setExporting(false);
    }
  };

  const handleExportLogsCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      `alan-tracker-habit-logs-${stamp}.csv`,
      exportHabitLogsToCsv(habitLogs, habits),
      "text/csv;charset=utf-8"
    );
  };

  const handleExportTasksCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      `alan-tracker-tasks-${stamp}.csv`,
      exportTasksToCsv(tasks),
      "text/csv;charset=utf-8"
    );
  };

  const handleExportExpensesCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      `alan-tracker-expenses-${stamp}.csv`,
      exportExpensesToCsv(expenses, expenseSettings.categories),
      "text/csv;charset=utf-8"
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImporting(true);
    setImportError(null);
    setImportStatus(null);
    try {
      const raw = await file.text();
      const res = await importBackupJson(raw);
      setImportStatus(
        `Restored ${res.restoredHabits} habit(s), ${res.restoredHabitLogs} habit log(s), ${res.restoredTasks} task(s), ${res.restoredProjects} project(s), ${res.restoredExpenses} expense(s), ${res.restoredAchievements} achievement(s), ${res.restoredCalendarEvents} calendar event(s), ${res.restoredGoals} goal(s), and ${res.restoredDayNotes} journal note(s).`
      );
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : "Failed to import backup."
      );
    } finally {
      setImporting(false);
    }
  };

  const handleDryRun = async () => {
    setMigrating(true);
    setMigrationError(null);
    setMigrationStatus(null);
    try {
      const report = await runMigrationDryRun();
      setDryRunReport(report);
    } catch (err) {
      setMigrationError(
        err instanceof Error ? err.message : "Failed to generate dry run."
      );
    } finally {
      setMigrating(false);
    }
  };

  const handleExecuteMigration = async () => {
    if (!dryRunReport) return;
    setMigrating(true);
    setMigrationError(null);
    setMigrationStatus(null);
    try {
      const res = await applyMigration(dryRunReport);
      setMigrationStatus(
        `Migration complete: applied ${res.writtenOps} update(s), preserved ${res.skippedLogs} existing v2 log(s). Legacy logs/ left intact.`
      );
      const refreshed = await runMigrationDryRun();
      setDryRunReport(refreshed);
    } catch (err) {
      setMigrationError(
        err instanceof Error ? err.message : "Migration execution failed."
      );
    } finally {
      setMigrating(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageBanner
        title="Settings & Portfolio Backup"
        subtitle="Update your profile identity, per-year motto, heatmap palette, appearance, and backups."
        icon={
          <SettingsIcon className="h-4 w-4 shrink-0 text-[var(--tone-green)]" />
        }
      />

      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <User className="h-4 w-4 text-[var(--tone-green)]" />
          <h2 className="text-sm font-semibold">GitHub Portfolio Profile</h2>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="set-name"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Display Name
              </label>
              <input
                id="set-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="set-handle"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Handle
              </label>
              <input
                id="set-handle"
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="set-motto"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Default Motto / Bio
            </label>
            <input
              id="set-motto"
              type="text"
              value={motto}
              onChange={(e) => setMotto(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold">
                Per-Year Motto &amp; Focus Badge
              </span>
              <div className="flex flex-wrap gap-1">
                {availableYears.map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => setSelectedYear(y)}
                    className={`rounded-lg px-2 py-0.5 font-mono-num text-[11px] font-medium ${
                      selectedYear === y
                        ? "bg-emerald-600 text-white"
                        : "border border-[var(--border-default)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {y}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="set-year-focus"
                  className="mb-1 block text-[11px] text-[var(--text-secondary)]"
                >
                  {selectedYear} Focus Badge
                </label>
                <input
                  id="set-year-focus"
                  type="text"
                  value={yearFocusLabel}
                  onChange={(e) => setYearFocusLabel(e.target.value)}
                  placeholder={`${selectedYear} Focus`}
                  className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label
                  htmlFor="set-year-motto"
                  className="mb-1 block text-[11px] text-[var(--text-secondary)]"
                >
                  {selectedYear} Motto (overrides default)
                </label>
                <input
                  id="set-year-motto"
                  type="text"
                  value={yearMotto}
                  onChange={(e) => setYearMotto(e.target.value)}
                  placeholder="Optional year-specific motto"
                  className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[var(--text-secondary)]">
              <span>
                {yearSummaries[selectedYear]
                  ? `Cached ${selectedYear} summary: ${yearSummaries[selectedYear].totalCheckIns} check-ins across ${yearSummaries[selectedYear].activeDays} days`
                  : `No saved ${selectedYear} summary snapshot yet.`}
              </span>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await saveYearSummary(selectedYear);
                    setSummarySaved(true);
                    setTimeout(() => setSummarySaved(false), 2000);
                  } catch {
                    // Banner displays error
                  }
                }}
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--text-primary)] hover:border-emerald-500/50"
              >
                {summarySaved
                  ? "Summary Saved"
                  : `Save ${selectedYear} Summary`}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Save Profile
            </button>
            {saved && (
              <span className="flex items-center gap-1 text-xs text-[var(--tone-green)]">
                <Check className="h-3.5 w-3.5" />
                Saved
              </span>
            )}
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <Palette className="h-4 w-4 text-[var(--tone-green)]" />
          <h2 className="text-sm font-semibold">Custom Heatmap Theme</h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {(Object.keys(HEATMAP_THEMES) as HeatmapThemeId[]).map((themeId) => {
            const theme = HEATMAP_THEMES[themeId];
            const active = profile.heatmapTheme === themeId;
            return (
              <button
                key={themeId}
                type="button"
                onClick={() => updateProfile({ heatmapTheme: themeId }).catch(() => {})}
                className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                  active
                    ? "border-emerald-500 bg-emerald-500/10"
                    : "border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-[var(--text-secondary)]/50"
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-xs font-semibold">{theme.name}</span>
                  {active && <Check className="h-3.5 w-3.5 text-[var(--tone-green)]" />}
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  {theme.description}
                </p>
                <div className="mt-3 flex gap-1.5">
                  {theme.levels.map((color, i) => (
                    <span
                      key={i}
                      className="h-4 w-4 rounded-[3px] border border-[var(--border-muted)]"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <h2 className="mb-3 text-sm font-semibold">Appearance</h2>
        <div className="grid grid-cols-3 gap-2.5">
          {(
            [
              { id: "dark", label: "Dark", Icon: Moon },
              { id: "light", label: "Light", Icon: Sun },
              { id: "system", label: "System", Icon: Monitor },
            ] as { id: ColorMode; label: string; Icon: React.ElementType }[]
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => updateProfile({ colorMode: id }).catch(() => {})}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                profile.colorMode === id
                  ? "border-emerald-500 bg-emerald-500/15 text-[var(--tone-green)]"
                  : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Google Calendar Real-Time Sync */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Calendar className="h-4 w-4 text-[var(--tone-sky)]" />
              Google Calendar Two-Way Sync (Events, Birthdays, Festivals &amp; Gmail Tickets)
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Syncs events, Contacts Birthdays, Indian Festivals, and{" "}
              <strong>Events from Gmail</strong> (movie tickets, flights, Gemini
              bookings with reminders) into Today, Planner &amp; Notifications —
              and lets you push Planner deadlines, Events &amp; Birthdays back
              to Google Calendar.
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              googleCalendarStatus.connected && googleCalendarStatus.canWrite
                ? "border-emerald-500/40 bg-emerald-500/10 text-[var(--tone-green)]"
                : googleCalendarStatus.connected
                ? "border-amber-500/40 bg-amber-500/10 text-[var(--tone-amber)]"
                : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
            }`}
          >
            {googleCalendarStatus.connected
              ? googleCalendarStatus.canWrite
                ? googleCalendarStatus.webhookActive
                  ? "Two-Way Push Active"
                  : "Two-Way Connected"
                : "Read-Only (Reconnect to Write)"
              : "Not Connected"}
          </span>
        </div>

        {googleCalendarStatus.connected && (
          <div className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 text-xs sm:grid-cols-3">
            <div>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Synced Calendars
              </span>
              <p className="font-mono-num font-semibold">
                {googleCalendarStatus.calendarCount} ({calendarEvents.length}{" "}
                events)
              </p>
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Last Synced
              </span>
              <p className="font-mono-num font-semibold">
                {googleCalendarStatus.lastSyncedAt
                  ? new Date(googleCalendarStatus.lastSyncedAt).toLocaleString()
                  : "Pending"}
              </p>
            </div>
            <div>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Webhook Push
              </span>
              <p className="font-mono-num font-semibold">
                {googleCalendarStatus.webhookActive &&
                googleCalendarStatus.watchExpiresAt
                  ? `Active til ${googleCalendarStatus.watchExpiresAt.slice(0, 10)}`
                  : "Auto-sync on open / focus"}
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={connectingGcal || calendarSyncing || !user}
            onClick={async () => {
              setConnectingGcal(true);
              setGcalError(null);
              setGcalBanner(null);
              try {
                await connectGoogleCalendar();
              } catch (err) {
                setGcalError(
                  err instanceof Error
                    ? err.message
                    : "Unable to start Google Calendar connection."
                );
                setConnectingGcal(false);
              }
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Calendar className="h-3.5 w-3.5" />
            {connectingGcal
              ? "Redirecting..."
              : googleCalendarStatus.connected
              ? "Reconnect Google Calendar"
              : "Connect Google Calendar"}
          </button>

          {googleCalendarStatus.connected && (
            <>
              <button
                type="button"
                disabled={calendarSyncing}
                onClick={async () => {
                  setGcalError(null);
                  setGcalBanner(null);
                  try {
                    await syncGoogleCalendar(false);
                    setGcalBanner("Calendar events and birthdays synced.");
                  } catch (err) {
                    setGcalError(
                      err instanceof Error ? err.message : "Sync failed."
                    );
                  }
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-medium hover:border-emerald-500/40 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    calendarSyncing ? "animate-spin" : ""
                  }`}
                />
                {calendarSyncing ? "Syncing..." : "Sync Now"}
              </button>

              <button
                type="button"
                disabled={calendarSyncing}
                onClick={async () => {
                  setGcalError(null);
                  setGcalBanner(null);
                  try {
                    await disconnectGoogleCalendar();
                    setGcalBanner(
                      "Disconnected Google Calendar and cleared synced events."
                    );
                  } catch (err) {
                    setGcalError(
                      err instanceof Error
                        ? err.message
                        : "Failed disconnecting."
                    );
                  }
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-[var(--tone-rose)] hover:bg-rose-500/20 disabled:opacity-50"
              >
                <Link2Off className="h-3.5 w-3.5" />
                Disconnect
              </button>
            </>
          )}
        </div>

        {gcalBanner && (
          <p className="text-xs text-[var(--tone-green)]">{gcalBanner}</p>
        )}
        {(gcalError || googleCalendarStatus.lastSyncError) && (
          <p className="text-xs text-[var(--tone-rose)]">
            {gcalError || googleCalendarStatus.lastSyncError}
          </p>
        )}

        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[11px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
            For Gmail / Gemini / Wallet Bookings &amp; Two-Way Write
          </span>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>
              If you upgraded from an older read-only token, click{" "}
              <strong>Reconnect Google Calendar</strong> above once so the app
              receives permission to create Planner tasks, Events, and Birthdays
              on your Google Calendar.
            </li>
            <li>
              In{" "}
              <strong>Google Calendar -&gt; Settings -&gt; Events from Gmail</strong>
              , keep{" "}
              <em>
                &ldquo;Show events automatically created by Gmail in my
                calendar&rdquo;
              </em>{" "}
              enabled so movie tickets, flights, and hotel reservations added by
              Gmail/Gemini appear automatically under{" "}
              <strong>Gmail / Tickets</strong>.{" "}
              <em>
                (Note: Google does not provide a consumer API to read passes
                directly from Google Wallet if no Gmail/Calendar entry was
                created.)
              </em>
            </li>
          </ul>
        </div>
        <details className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[11px] text-[var(--text-secondary)]">
          <summary className="cursor-pointer font-medium text-[var(--text-primary)]">
            Server Setup Checklist (Google Cloud + Vercel Env Vars)
          </summary>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>
              Enable <strong>Google Calendar API</strong> in Google Cloud
              Console for project <code>alan-personal-tracker</code>.
            </li>
            <li>
              Add Authorized Redirect URI{" "}
              <code>
                https://alan-personal-tracker-app.vercel.app/api/gcal/callback
              </code>{" "}
              (and <code>http://localhost:3000/api/gcal/callback</code> for
              local dev).
            </li>
            <li>
              Set OAuth Consent Screen publishing status to{" "}
              <strong>Production</strong> so your refresh token never expires
              after 7 days (click Advanced -&gt; Continue on first personal
              consent).
            </li>
            <li>
              Configure Vercel env vars: <code>GOOGLE_OAUTH_CLIENT_ID</code>,{" "}
              <code>GOOGLE_OAUTH_CLIENT_SECRET</code>,{" "}
              <code>FIREBASE_SERVICE_ACCOUNT_JSON</code>, and optional{" "}
              <code>CRON_SECRET</code>.
            </li>
          </ul>
        </details>
      </section>

      {/* Data Backup, CSV Export & Validated Import */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div>
          <h2 className="text-sm font-semibold">
            Data Backup, Export &amp; Import
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Download a full read-only JSON backup, export CSV spreadsheets, or
            restore from a validated JSON backup.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          <button
            type="button"
            onClick={handleExportJson}
            disabled={exporting || !user}
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-[var(--tone-green)] transition hover:bg-emerald-500/25 disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? "Exporting..." : "Export JSON Backup"}
          </button>

          <button
            type="button"
            onClick={handleExportLogsCsv}
            disabled={!user}
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-medium transition hover:border-emerald-500/40 disabled:opacity-60"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Habit Logs CSV
          </button>

          <button
            type="button"
            onClick={handleExportTasksCsv}
            disabled={!user}
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-medium transition hover:border-emerald-500/40 disabled:opacity-60"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Tasks CSV
          </button>

          <button
            type="button"
            onClick={handleExportExpensesCsv}
            disabled={!user}
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-medium transition hover:border-emerald-500/40 disabled:opacity-60"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Expenses CSV
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing || !user}
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-medium transition hover:border-sky-500/40 disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" />
            {importing ? "Importing..." : "Import JSON Backup"}
          </button>
        </div>

        {exportSummary && (
          <p className="text-xs text-[var(--tone-green)]">{exportSummary}</p>
        )}
        {exportError && <p className="text-xs text-[var(--tone-rose)]">{exportError}</p>}
        {importStatus && (
          <p className="text-xs text-[var(--tone-green)]">{importStatus}</p>
        )}
        {importError && <p className="text-xs text-[var(--tone-rose)]">{importError}</p>}
      </section>

      {/* Schema v2 Migration Dry-Run & Execution */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[var(--tone-green)]" />
              <h2 className="text-sm font-semibold">
                Schema Migration (v{profile.schemaVersion} → v2)
              </h2>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Preview assumed start dates and target snapshots in dry-run mode
              before migrating legacy logs to habitLogs/.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDryRun}
              disabled={migrating || !user}
              className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium hover:border-emerald-500/40 disabled:opacity-60 sm:flex-initial"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {migrating ? "Checking..." : "Run Dry-Run"}
            </button>

            {dryRunReport && (
              <button
                type="button"
                onClick={handleExecuteMigration}
                disabled={migrating}
                className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 sm:flex-initial"
              >
                <Play className="h-3.5 w-3.5" />
                Apply Migration
              </button>
            )}
          </div>
        </div>

        {dryRunReport && (
          <div className="space-y-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 text-xs">
            <p className="font-mono-num">
              Habits to upgrade: {dryRunReport.summary.habitsToUpgrade} · Logs
              to create: {dryRunReport.summary.logsToCreate} · Already in v2:{" "}
              {dryRunReport.summary.logsSkippedExisting} · Tasks to upgrade:{" "}
              {dryRunReport.summary.tasksToUpgrade}
            </p>
            {dryRunReport.habits.map((h) => (
              <p key={h.habitId} className="text-[11px] text-[var(--text-secondary)]">
                • <strong>{h.title}</strong>: startDate={h.assumedStartDate} (
                {h.startDateReason}), min={h.minTarget}, stretch=
                {h.stretchTarget}
              </p>
            ))}
            {dryRunReport.logs.slice(0, 8).map((l) => (
              <p key={l.docId} className="text-[11px] text-[var(--text-secondary)]">
                • <span className="font-mono-num">{l.docId}</span> [{l.action}]:
                value={l.value}, {l.targetSnapshotSource}
              </p>
            ))}
            {dryRunReport.logs.length > 8 && (
              <p className="text-[11px] text-[var(--text-secondary)]">
                …and {dryRunReport.logs.length - 8} more log entries.
              </p>
            )}
          </div>
        )}

        {migrationStatus && (
          <p className="text-xs text-[var(--tone-green)]">{migrationStatus}</p>
        )}
        {migrationError && (
          <p className="text-xs text-[var(--tone-rose)]">{migrationError}</p>
        )}
      </section>

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div>
          <p className="text-xs font-medium">Signed in as</p>
          <p className="font-mono-num text-xs text-[var(--text-secondary)]">
            {user?.email || user?.uid}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PwaInstallButton />
          <button
            type="button"
            onClick={signOut}
            className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-[var(--tone-rose)] hover:bg-rose-500/20"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </section>
    </div>
  );
}
