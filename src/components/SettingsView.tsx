"use client";

import React, { useEffect, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { HEATMAP_THEMES } from "@/lib/themes";
import { exportUserDataReadOnly } from "@/lib/backup";
import { ColorMode, HeatmapThemeId } from "@/types/tracker";
import {
  Check,
  Download,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Sun,
  User,
} from "lucide-react";

export function SettingsView() {
  const { user, profile, updateProfile, signOut } = useTracker();

  const [displayName, setDisplayName] = useState(profile.displayName);
  const [handle, setHandle] = useState(profile.handle);
  const [motto, setMotto] = useState(profile.motto);
  const [saved, setSaved] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportSummary, setExportSummary] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setHandle(profile.handle);
    setMotto(profile.motto);
  }, [profile.displayName, profile.handle, profile.motto]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({
      displayName: displayName.trim() || "Alan S",
      handle: handle.trim() || "@alansahai",
      motto: motto.trim(),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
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
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const a = document.createElement("a");
      a.href = url;
      a.download = `alan-tracker-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportSummary(
        `Exported ${payload.habits.length} habit(s), ${payload.logs.length} day log(s), and ${payload.tasks.length} task(s).`
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Failed to export backup."
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Profile Settings */}
      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <User className="h-4 w-4 text-emerald-400" />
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
              2027 Motto / Bio
            </label>
            <input
              id="set-motto"
              type="text"
              value={motto}
              onChange={(e) => setMotto(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Save Profile
            </button>
            {saved && (
              <span className="flex items-center gap-1 text-xs text-emerald-400">
                <Check className="h-3.5 w-3.5" />
                Saved
              </span>
            )}
          </div>
        </form>
      </section>

      {/* Custom Heatmap Themes */}
      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          <Palette className="h-4 w-4 text-emerald-400" />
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
                onClick={() => updateProfile({ heatmapTheme: themeId })}
                className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                  active
                    ? "border-emerald-500 bg-emerald-500/10"
                    : "border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-[var(--text-secondary)]/50"
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-xs font-semibold">{theme.name}</span>
                  {active && <Check className="h-3.5 w-3.5 text-emerald-400" />}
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

      {/* Appearance Mode */}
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
              onClick={() => updateProfile({ colorMode: id })}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                profile.colorMode === id
                  ? "border-emerald-500 bg-emerald-500/15 text-emerald-400"
                  : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Data Backup (Read-Only) */}
      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">
              Data Backup (Read-Only JSON Export)
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Reads your current profile, habits, logs, and tasks without making
              any changes.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportJson}
            disabled={exporting || !user}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-400 transition hover:bg-emerald-500/25 disabled:opacity-60"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? "Exporting..." : "Export JSON Backup"}
          </button>
        </div>
        {exportSummary && (
          <p className="mt-2.5 text-xs text-emerald-400">{exportSummary}</p>
        )}
        {exportError && (
          <p className="mt-2.5 text-xs text-rose-400">{exportError}</p>
        )}
      </section>

      {/* Account */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div>
          <p className="text-xs font-medium">Signed in as</p>
          <p className="font-mono-num text-xs text-[var(--text-secondary)]">
            {user?.email || user?.uid}
          </p>
        </div>
        <button
          type="button"
          onClick={signOut}
          className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/20"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </section>
    </div>
  );
}
