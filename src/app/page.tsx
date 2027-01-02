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
import { ProjectsView } from "@/components/ProjectsView";
import { MeetingsView } from "@/components/MeetingsView";
import { ExpensesView } from "@/components/ExpensesView";
import { DiaryView } from "@/components/DiaryView";
import { VaultView } from "@/components/VaultView";
import { GoalsView } from "@/components/GoalsView";
import { SettingsView } from "@/components/SettingsView";
import { UndoToast } from "@/components/UndoToast";
import { FocusTimerBanner } from "@/components/FocusTimerBanner";
import { CommandPalette } from "@/components/CommandPalette";
import { ModalDialog } from "@/components/ModalDialog";
import { initPwaInstallListener } from "@/components/PwaInstallButton";
import { useTracker } from "@/context/TrackerContext";
import {
  AlertCircle,
  Award,
  BookOpen,
  CalendarCheck2,
  ChevronDown,
  ClipboardList,
  Cloud,
  CloudOff,
  Command,
  Flame,
  FolderGit2,
  LayoutDashboard,
  LayoutGrid,
  ListTodo,
  RefreshCw,
  Settings,
  SunMedium,
  Target,
  Wallet,
  X,
} from "lucide-react";

interface NavItemConfig {
  id: AppTabId;
  label: string;
  description: string;
  Icon: React.ElementType;
  mobilePrimary?: boolean;
  compactPrimary?: boolean;
}

const NAV_ITEMS: NavItemConfig[] = [
  {
    id: "today",
    label: "Today",
    description: "Daily focus, habits, reminders & check-in",
    Icon: SunMedium,
    mobilePrimary: true,
    compactPrimary: true,
  },
  {
    id: "dashboard",
    label: "Portfolio",
    description: "GitHub-style heatmap & habit streaks",
    Icon: LayoutDashboard,
    mobilePrimary: true,
    compactPrimary: true,
  },
  {
    id: "habits",
    label: "Habits",
    description: "Manage habits & target history",
    Icon: CalendarCheck2,
    mobilePrimary: true,
    compactPrimary: true,
  },
  {
    id: "tasks",
    label: "Planner",
    description: "Deadlines, reminders & .ics export",
    Icon: ListTodo,
    mobilePrimary: true,
    compactPrimary: true,
  },
  {
    id: "projects",
    label: "Projects",
    description: "Build log, blockers & synced tasks",
    Icon: FolderGit2,
    compactPrimary: true,
  },
  {
    id: "meetings",
    label: "Meetings",
    description: "Church, College & Office MoM notes + PNG/PDF",
    Icon: ClipboardList,
  },
  {
    id: "expenses",
    label: "Expenses",
    description: "INR spending log, budgets & CSV",
    Icon: Wallet,
  },
  {
    id: "diary",
    label: "Diary",
    description: "Long-form daily diary, tags & On This Day",
    Icon: BookOpen,
  },
  {
    id: "vault",
    label: "Vault",
    description: "Certificates, patents, hackathons & resume text",
    Icon: Award,
  },
  {
    id: "goals",
    label: "Goals",
    description: "Annual & quarterly milestones",
    Icon: Target,
  },
  {
    id: "settings",
    label: "Settings",
    description: "Profile, themes & JSON/CSV backups",
    Icon: Settings,
  },
];

const DESKTOP_MAIN_ITEMS = NAV_ITEMS.filter((i) => i.id !== "settings");
const COMPACT_MAIN_ITEMS = DESKTOP_MAIN_ITEMS.filter((i) => i.compactPrimary);
const COMPACT_MORE_ITEMS = DESKTOP_MAIN_ITEMS.filter((i) => !i.compactPrimary);
const MOBILE_PRIMARY_ITEMS = NAV_ITEMS.filter((i) => i.mobilePrimary);
const MOBILE_MORE_ITEMS = NAV_ITEMS.filter((i) => !i.mobilePrimary);

function AppShell() {
  const [activeTab, setActiveTab] = useState<AppTabId>("today");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [desktopMoreOpen, setDesktopMoreOpen] = useState(false);

  useEffect(() => {
    initPwaInstallListener();
  }, []);

  // Support deep links back from OAuth redirects (e.g. /?tab=settings&gcal=connected)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab");
    if (
      tabParam === "today" ||
      tabParam === "dashboard" ||
      tabParam === "habits" ||
      tabParam === "tasks" ||
      tabParam === "projects" ||
      tabParam === "meetings" ||
      tabParam === "expenses" ||
      tabParam === "diary" ||
      tabParam === "vault" ||
      tabParam === "goals" ||
      tabParam === "settings"
    ) {
      setActiveTab(tabParam);
    }
    if (params.has("gcal")) {
      try {
        window.sessionStorage.setItem(
          "alan_gcal_oauth_result",
          JSON.stringify({
            gcal: params.get("gcal"),
            msg: params.get("gcalMessage") || "",
          })
        );
      } catch {
        // Ignore storage error
      }
    }
    if (tabParam || params.has("gcal")) {
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, "", cleanUrl);
    }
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

  const selectTab = (id: AppTabId) => {
    setActiveTab(id);
    setMobileMoreOpen(false);
    setDesktopMoreOpen(false);
  };

  const mobileOverflowActive = MOBILE_MORE_ITEMS.some(
    (item) => item.id === activeTab
  );
  const compactOverflowActive = COMPACT_MORE_ITEMS.some(
    (item) => item.id === activeTab
  );

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-canvas)] pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-10">
      <header className="sticky top-0 z-30 border-b border-[var(--border-default)] bg-[var(--bg-surface)]/95 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => selectTab("dashboard")}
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
            {/* Tablet / small-desktop navigation (768px - 1279px) */}
            <nav
              aria-label="Primary"
              className="hidden items-center gap-1 md:flex xl:hidden"
            >
              {COMPACT_MAIN_ITEMS.map(({ id, label, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => selectTab(id)}
                    className={`flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium transition ${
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

              {COMPACT_MORE_ITEMS.length > 0 && (
                <div className="relative">
                  <button
                    type="button"
                    aria-expanded={desktopMoreOpen}
                    onClick={() => setDesktopMoreOpen((v) => !v)}
                    className={`flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium transition ${
                      compactOverflowActive
                        ? "bg-[var(--bg-subtle)] text-[var(--tone-green)] ring-1 ring-[var(--border-default)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    More
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>

                  {desktopMoreOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-2 w-56 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-1.5 shadow-xl"
                    >
                      {COMPACT_MORE_ITEMS.map(
                        ({ id, label, description, Icon }) => {
                          const active = activeTab === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              role="menuitem"
                              onClick={() => selectTab(id)}
                              className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left transition ${
                                active
                                  ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] hover:text-[var(--text-primary)]"
                              }`}
                            >
                              <Icon
                                className={`mt-0.5 h-4 w-4 shrink-0 ${
                                  active ? "text-[var(--tone-green)]" : ""
                                }`}
                              />
                              <div className="min-w-0">
                                <span className="block text-xs font-semibold text-[var(--text-primary)]">
                                  {label}
                                </span>
                                <span className="block truncate text-[10px] text-[var(--text-secondary)]">
                                  {description}
                                </span>
                              </div>
                            </button>
                          );
                        }
                      )}
                    </div>
                  )}
                </div>
              )}
            </nav>

            {/* Full Desktop navigation (1280px+) */}
            <nav
              aria-label="Primary desktop"
              className="hidden items-center gap-1 xl:flex"
            >
              {DESKTOP_MAIN_ITEMS.map(({ id, label, Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => selectTab(id)}
                    className={`flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium transition ${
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

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette and quick add"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
            >
              <Command className="h-3.5 w-3.5 text-[var(--tone-green)]" />
              <span className="md:hidden">Quick</span>
              <span className="hidden font-mono-num text-[11px] md:inline">
                Ctrl+K
              </span>
            </button>

            <button
              type="button"
              onClick={() => selectTab("settings")}
              aria-label="Settings"
              aria-current={activeTab === "settings" ? "page" : undefined}
              className={`flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border p-2 transition ${
                activeTab === "settings"
                  ? "border-emerald-500/40 bg-emerald-500/15 text-[var(--tone-green)]"
                  : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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

      <NotificationBar
        onGoToTasks={activeTab === "tasks" ? undefined : () => selectTab("tasks")}
      />

      <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-3 py-4 sm:px-4 sm:py-5">
        <FocusTimerBanner />
        {dataLoading ? (
          <div className="space-y-4">
            <div className="h-28 animate-pulse rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)]" />
            <div className="h-48 animate-pulse rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)]" />
          </div>
        ) : (
          <ErrorBoundary
            label={NAV_ITEMS.find((n) => n.id === activeTab)?.label}
          >
            {activeTab === "today" && <TodayView onNavigate={selectTab} />}
            {activeTab === "dashboard" && (
              <DashboardView onNavigate={selectTab} />
            )}
            {activeTab === "habits" && <HabitTrackerView />}
            {activeTab === "tasks" && (
              <TaskPlannerView onOpenSettings={() => selectTab("settings")} />
            )}
            {activeTab === "projects" && <ProjectsView />}
            {activeTab === "meetings" && <MeetingsView />}
            {activeTab === "expenses" && <ExpensesView />}
            {activeTab === "diary" && <DiaryView />}
            {activeTab === "vault" && <VaultView />}
            {activeTab === "goals" && <GoalsView />}
            {activeTab === "settings" && <SettingsView />}
          </ErrorBoundary>
        )}
      </main>

      <CommandPalette
        open={paletteOpen}
        onOpen={() => setPaletteOpen(true)}
        onClose={() => setPaletteOpen(false)}
        onNavigate={selectTab}
      />

      <UndoToast />

      {/* Mobile More Modules Sheet */}
      <ModalDialog
        open={mobileMoreOpen}
        onClose={() => setMobileMoreOpen(false)}
        title="More Sections"
        maxWidthClass="max-w-md"
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {MOBILE_MORE_ITEMS.map(({ id, label, description, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectTab(id)}
                className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${
                  active
                    ? "border-emerald-500/50 bg-emerald-500/10"
                    : "border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-[var(--text-secondary)]/50"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] ${
                    active
                      ? "text-[var(--tone-green)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-[var(--text-primary)]">
                    {label}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[var(--text-secondary)]">
                    {description}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </ModalDialog>

      {/* Clean 5-slot Mobile Navigation (360px+) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border-default)] bg-[var(--bg-surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        {MOBILE_PRIMARY_ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => selectTab(id)}
              className={`flex min-h-[52px] flex-col items-center justify-center gap-1 border-t-2 py-2 text-[11px] font-medium transition ${
                active
                  ? "border-[var(--tone-green)] font-semibold text-[var(--tone-green)]"
                  : "border-transparent text-[var(--text-secondary)]"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMoreOpen(true)}
          aria-expanded={mobileMoreOpen}
          className={`flex min-h-[52px] flex-col items-center justify-center gap-1 border-t-2 py-2 text-[11px] font-medium transition ${
            mobileOverflowActive
              ? "border-[var(--tone-green)] font-semibold text-[var(--tone-green)]"
              : "border-transparent text-[var(--text-secondary)]"
          }`}
        >
          <LayoutGrid className="h-5 w-5" />
          <span>More</span>
        </button>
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
