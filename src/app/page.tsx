"use client";

import React, { useState } from "react";
import { AuthGate } from "@/components/AuthGate";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { NotificationBar } from "@/components/NotificationBar";
import { DashboardView } from "@/components/DashboardView";
import { HabitTrackerView } from "@/components/HabitTrackerView";
import { TaskPlannerView } from "@/components/TaskPlannerView";
import { SettingsView } from "@/components/SettingsView";
import { useTracker } from "@/context/TrackerContext";
import {
  AlertCircle,
  CalendarCheck2,
  Flame,
  LayoutDashboard,
  ListTodo,
  Settings,
  X,
} from "lucide-react";

type TabId = "dashboard" | "habits" | "tasks" | "settings";

const NAV_ITEMS: { id: TabId; label: string; Icon: React.ElementType }[] = [
  { id: "dashboard", label: "Portfolio", Icon: LayoutDashboard },
  { id: "habits", label: "Habits", Icon: CalendarCheck2 },
  { id: "tasks", label: "Planner", Icon: ListTodo },
  { id: "settings", label: "Settings", Icon: Settings },
];

function AppShell() {
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const { dataLoading, dataError, clearDataError, selectedYear } = useTracker();

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-canvas)] pb-20 sm:pb-8">
      <header className="sticky top-0 z-30 border-b border-[var(--border-default)] bg-[var(--bg-surface)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <button
            type="button"
            onClick={() => setActiveTab("dashboard")}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-400">
              <Flame className="h-4 w-4" />
            </span>
            <div>
              <span className="block text-sm font-bold tracking-tight">
                Alan · {selectedYear}
              </span>
              <span className="block text-[10px] text-[var(--text-secondary)]">
                Productivity Portfolio
              </span>
            </div>
          </button>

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
                  onClick={() => setActiveTab(id)}
                  className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                    active
                      ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${active ? "text-emerald-400" : ""}`}
                  />
                  {label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {dataError && (
        <div className="border-b border-rose-500/30 bg-rose-500/10">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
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

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5">
        {dataLoading ? (
          <div className="space-y-4">
            <div className="h-28 animate-pulse rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)]" />
            <div className="h-48 animate-pulse rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)]" />
          </div>
        ) : (
          <ErrorBoundary label={NAV_ITEMS.find((n) => n.id === activeTab)?.label}>
            {activeTab === "dashboard" && (
              <DashboardView onNavigate={setActiveTab} />
            )}
            {activeTab === "habits" && <HabitTrackerView />}
            {activeTab === "tasks" && <TaskPlannerView />}
            {activeTab === "settings" && <SettingsView />}
          </ErrorBoundary>
        )}
      </main>

      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-[var(--border-default)] bg-[var(--bg-surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
      >
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition ${
                active ? "text-emerald-400" : "text-[var(--text-secondary)]"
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
