"use client";

import React, { useMemo } from "react";
import { useTracker } from "@/context/TrackerContext";
import { computeStreaks, countCompletedDaysInYear } from "@/lib/scoring";
import { formatShortDate, getDeadlineStatus } from "@/lib/dates";
import { QuickLogBar } from "./QuickLogBar";
import { ContributionHeatmap } from "./ContributionHeatmap";
import { MonthlyRecapCard } from "./MonthlyRecapCard";
import { WeeklyReviewCard } from "./WeeklyReviewCard";
import { PwaInstallButton } from "./PwaInstallButton";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Flame,
  Pin,
  Target,
  Trophy,
} from "lucide-react";

import { AppTabId } from "@/types/tracker";

export function DashboardView({
  onNavigate,
}: {
  onNavigate: (tab: AppTabId) => void;
}) {
  const {
    profile,
    habits,
    logsByDate,
    restDaysByDate,
    tasks,
    selectedYear,
    setSelectedYear,
  } = useTracker();

  const yearMeta = profile.yearSettings?.[String(selectedYear)];
  const activeMotto = yearMeta?.motto || profile.motto;
  const focusLabel = yearMeta?.focusLabel || `${selectedYear} Focus`;

  const overallStreaks = useMemo(
    () =>
      computeStreaks(
        habits,
        logsByDate,
        undefined,
        undefined,
        restDaysByDate
      ),
    [habits, logsByDate, restDaysByDate]
  );

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived),
    [habits]
  );

  const pinnedHabits = useMemo(() => {
    const pinned = activeHabits.filter((h) => h.pinned);
    return pinned.length > 0 ? pinned.slice(0, 6) : activeHabits.slice(0, 4);
  }, [activeHabits]);

  const upcomingTasks = useMemo(
    () =>
      tasks
        .filter((t) => !t.completed && !t.projectId)
        .sort((a, b) => a.deadline.localeCompare(b.deadline))
        .slice(0, 4),
    [tasks]
  );

  const initials = profile.displayName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-w-0 space-y-5">
      {/* GitHub-style Portfolio Header */}
      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5 sm:items-center sm:gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-emerald-500/40 bg-emerald-500/15 text-lg font-bold text-[var(--tone-green)] sm:h-16 sm:w-16 sm:text-xl">
              {initials || "AS"}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h1 className="text-lg font-bold tracking-tight sm:text-xl">
                  {profile.displayName}
                </h1>
                <span className="rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-0.5 font-mono-num text-xs text-[var(--text-secondary)]">
                  {profile.handle}
                </span>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono-num text-[11px] font-semibold text-[var(--tone-green)]">
                  {focusLabel}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                {activeMotto}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <PwaInstallButton compact />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:shrink-0 sm:gap-2.5">
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-2 text-center sm:px-3">
              <p className="flex items-center justify-center gap-1 font-mono-num text-sm font-bold text-[var(--tone-green)] sm:text-base">
                <Flame className="h-4 w-4 shrink-0" />
                {overallStreaks.current}d
              </p>
              <p className="text-[10px] text-[var(--text-secondary)]">Streak</p>
            </div>
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-2 text-center sm:px-3">
              <p className="flex items-center justify-center gap-1 font-mono-num text-sm font-bold text-[var(--tone-amber)] sm:text-base">
                <Trophy className="h-4 w-4 shrink-0" />
                {overallStreaks.longest}d
              </p>
              <p className="text-[10px] text-[var(--text-secondary)]">Best</p>
            </div>
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-2 text-center sm:px-3">
              <p className="flex items-center justify-center gap-1 font-mono-num text-sm font-bold sm:text-base">
                <Target className="h-4 w-4 shrink-0 text-[var(--tone-sky)]" />
                {activeHabits.length}
              </p>
              <p className="text-[10px] text-[var(--text-secondary)]">Habits</p>
            </div>
          </div>
        </div>
      </section>

      {/* 5-Second Quick Log Bar */}
      <QuickLogBar />

      {/* Yearly GitHub Contribution Heatmap */}
      <ContributionHeatmap
        year={selectedYear}
        onYearChange={setSelectedYear}
      />

      {/* Pinned Yearly Goals */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Pin className="h-4 w-4 shrink-0 text-[var(--tone-green)]" />
            <h2 className="text-sm font-semibold">
              Pinned {selectedYear} Goals
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("habits")}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--tone-green)] hover:bg-[var(--bg-subtle)]"
          >
            Manage habits <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {pinnedHabits.map((habit) => {
            const streaks = computeStreaks(habits, logsByDate, habit.id);
            const yearly = countCompletedDaysInYear(
              selectedYear,
              habits,
              logsByDate,
              habit.id
            );
            const pct = Math.min(
              100,
              Math.round((yearly.completedDays / yearly.daysInYear) * 100)
            );
            return (
              <div
                key={habit.id}
                className="min-w-0 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold">
                      {habit.title}
                    </h3>
                    {habit.description && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {habit.description}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono-num text-[11px] font-medium text-[var(--tone-green)]">
                    {streaks.current}d streak
                  </span>
                </div>

                <div className="mt-3">
                  <div className="mb-1 flex justify-between font-mono-num text-[11px] text-[var(--text-secondary)]">
                    <span>
                      {yearly.completedDays} / {yearly.daysInYear} days
                      {habit.type !== "boolean"
                        ? ` · ${yearly.totalUnits} ${habit.unit}`
                        : ""}
                    </span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Monthly Recap Card */}
      <MonthlyRecapCard year={selectedYear} />

      {/* Weekly Review & Insights */}
      <WeeklyReviewCard />

      {/* Upcoming Deadlines Snapshot */}
      <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-[var(--tone-sky)]" />
            <h2 className="text-sm font-semibold">Upcoming Deadlines</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("tasks")}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--tone-green)] hover:bg-[var(--bg-subtle)]"
          >
            Open planner <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {upcomingTasks.length === 0 ? (
          <p className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <CheckCircle2 className="h-4 w-4 text-[var(--tone-green)]" />
            All caught up! No pending deadlines.
          </p>
        ) : (
          <div className="space-y-2">
            {upcomingTasks.map((t) => {
              const status = getDeadlineStatus(t.deadline);
              return (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{t.title}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {t.tag} · {formatShortDate(t.deadline.split("T")[0])}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono-num font-semibold ${
                      status.urgency === "overdue"
                        ? "text-[var(--tone-rose)]"
                        : status.urgency === "today"
                        ? "text-[var(--tone-amber)]"
                        : status.urgency === "soon"
                        ? "text-[var(--tone-sky)]"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    {status.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
