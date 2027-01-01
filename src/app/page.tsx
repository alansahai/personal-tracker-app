"use client";

import React, { useEffect, useState } from "react";
import { AppTabId } from "@/types/tracker";
import { AuthGate } from "@/components/AuthGate";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { NotificationBar } from "@/components/NotificationBar";
import { DashboardView } from "@/components/DashboardView";
import { TodayView } from "@/components/TodayView";
import { HabitTrackerView } from "@/components/HabitTrackerView";
import { TaskPlannerView } from "@/components/TaskPlannerView";
import { GoalsView } from "@/components/GoalsView";
import { SettingsView } from "@/components/SettingsView";
import { UndoToast } from "@/components/UndoToast";
import { FocusTimerBanner } from "@/components/FocusTimerBanner";
import { CommandPalette } from "@/components/CommandPalette";
import { initPwaInstallListener } from "@/components/PwaInstallButton";
import { useTracker } from "@/context/TrackerContext";
import {
  AlertCircle,
  CalendarCheck2,
  Cloud,
  CloudOff,
  Command,
  Flame,
  LayoutDashboard,
  ListTodo,
  RefreshCw,
  Settings,
  SunMedium,
  Target,
  X,
} from "lucide-react";

const NAV_ITEMS: { id: AppTabId; label: string; Icon: React.ElementType }[] = [
  { id: "today", label: "Today", Icon: SunMedium },
  { id: "dashboard", label: "Portfolio", Icon: LayoutDashboard },
  { id: "habits", label: "Habits", Icon: CalendarCheck2 },
  { id: "tasks", label: "Planner", Icon: ListTodo },
  { id: "goals", label: "Goals", Icon: Target },
  { id: "settings", label: "Settings", Icon: Settings },
];

const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) => item.id !== "settings");

function AppShell() {
  const [activeTab, setActiveTab] = useState<AppTabId>("today");
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    initPwaInstallListener();
  }, []);
  const {
    profile,
    dataLoading,
    dataError,
    clearDataError,
    selectedYear,
    syncStatus,
  } = useTracker();

  const shortBrandName =
    (profile.displayName || "Alan").trim().split(/\s+/)[0] || "Alan";

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-canvas)] pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] sm:pb-10">
      <header className="sticky top-0 z-30 border-b border-[var(--border-default)] bg-[var(--bg-surface)]/95 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setActiveTab("dashboard")}
              className="flex min-w-0 items-center gap-2 text-left sm:gap-2.5"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-[var(--tone-green)]">
                <Flame className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <span className="block truncate text-sm font-bold tracking-tight">
                  {shortBrandName} · {selectedYear}
                </span>
                <span className="block truncate text-[10px] text-[var(--text-secondary)]">
                  {profile.handle || "Productivity Portfolio"}
                </span>
              </div>
            </button>

            {/* Offline / Sync Status Pill */}
            <span
              title={
                syncStatus === "offline"
                  ? "Offline — changes saved locally and will sync when online"
                  : syncStatus === "syncing"
                  ? "Syncing pending changes..."
                  : "All changes synced to cloud"
              }
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                syncStatus === "offline"
                  ? "border-amber-500/40 bg-amber-500/10 text-[var(--tone-amber)]"
                  : syncStatus === "syncing"
                  ? "border-sky-500/40 bg-sky-500/10 text-[var(--tone-sky)]"
                  : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
              }`}
            >
              {syncStatus === "offline" ? (
                <>
                  <CloudOff className="h-3 w-3" />
                  <span className="hidden sm:inline">Offline</span>
                </>
              ) : syncStatus === "syncing" ? (
                <>
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  <span className="hidden sm:inline">Syncing</span>
                </>
              ) : (
                <>
                  <Cloud className="h-3 w-3 text-[var(--tone-green)]" />
                  <span className="hidden sm:inline">Synced</span>
                </>
              )}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <nav
              aria-label="Primary"
              className="hidden items-center gap-1 sm:flex"
            >
              {NAV_ITEMS.map(({ id, label, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => setActiveTab(id)}
                    className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                      active
                        ? "bg-[var(--bg-subtle)] text-[var(--text-primary)] ring-1 ring-[var(--border-default)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${active ? "text-[var(--tone-green)]" : ""}`}
                    />
                    {label}
                  </button>
                );
              })}
            </nav>

            {/* Quick Add / Command Palette button (desktop + mobile) */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette and quick add"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
            >
              <Command className="h-3.5 w-3.5 text-[var(--tone-green)]" />
              <span className="sm:hidden">Quick</span>
              <span className="hidden font-mono-num text-[11px] sm:inline">
                Ctrl+K
              </span>
            </button>

            {/* Mobile settings button so 5-tab bottom bar remains spacious at 360px */}
            <button
              type="button"
              onClick={() => setActiveTab("settings")}
              aria-label="Settings"
              aria-current={activeTab === "settings" ? "page" : undefined}
              className={`flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border p-2 transition sm:hidden ${
                activeTab === "settings"
                  ? "border-emerald-500/40 bg-emerald-500/15 text-[var(--tone-green)]"
                  : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
              }`}
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {dataError && (
        <div className="border-b border-rose-500/30 bg-rose-500/10">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 text-xs text-[var(--tone-rose)]">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{dataError}</span>
            </div>
            <button
              type="button"
              onClick={clearDataError}
              aria-label="Dismiss error"
              className="rounded p-1 hover:bg-rose-500/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <NotificationBar onGoToTasks={() => setActiveTab("tasks")} />

      <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-3 py-4 sm:px-4 sm:py-5">
        <FocusTimerBanner />
        {dataLoading ? (
          <div className="space-y-4">
            <div className="h-28 animate-pulse rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)]" />
            <div className="h-48 animate-pulse rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)]" />
          </div>
        ) : (
          <ErrorBoundary label={NAV_ITEMS.find((n) => n.id === activeTab)?.label}>
            {activeTab === "today" && (
              <TodayView onNavigate={setActiveTab} />
            )}
            {activeTab === "dashboard" && (
              <DashboardView onNavigate={setActiveTab} />
            )}
            {activeTab === "habits" && <HabitTrackerView />}
            {activeTab === "tasks" && <TaskPlannerView />}
            {activeTab === "goals" && <GoalsView />}
            {activeTab === "settings" && <SettingsView />}
          </ErrorBoundary>
        )}
      </main>

      <CommandPalette
        open={paletteOpen}
        onOpen={() => setPaletteOpen(true)}
        onClose={() => setPaletteOpen(false)}
        onNavigate={setActiveTab}
      />

      <UndoToast />

      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border-default)] bg-[var(--bg-surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
      >
        {MOBILE_NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => setActiveTab(id)}
              className={`flex min-h-[52px] flex-col items-center justify-center gap-1 border-t-2 py-2 text-[11px] font-medium transition ${
                active
                  ? "border-[var(--tone-green)] text-[var(--tone-green)] font-semibold"
                  : "border-transparent text-[var(--text-secondary)]"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function HomePage() {
  return (
    <AuthGate>
      <AppShell />
    </AuthGate>
  );
}
