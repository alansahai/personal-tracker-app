"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { computeWeeklyInsights } from "@/lib/insights";
import { formatShortDate, toLocalDateKey } from "@/lib/dates";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  BookMarked,
  Check,
  Minus,
  Sparkles,
} from "lucide-react";

export function WeeklyReviewCard() {
  const {
    habits,
    logsByDate,
    restDaysByDate,
    tasks,
    weeklyReviews,
    saveWeeklyReview,
  } = useTracker();

  const todayKey = toLocalDateKey(new Date());

  const report = useMemo(
    () =>
      computeWeeklyInsights({
        habits,
        logsByDate,
        restDaysByDate,
        tasks,
        todayKey,
        windowWeeks: 8,
      }),
    [habits, logsByDate, restDaysByDate, tasks, todayKey]
  );

  const savedCurrent = weeklyReviews[report.currentWeek.weekKey];
  const savedPrevious = weeklyReviews[report.previousWeek.weekKey];

  const [highlight, setHighlight] = useState(savedCurrent?.highlight || "");
  const [noteForNextWeek, setNoteForNextWeek] = useState(
    savedCurrent?.noteForNextWeek || ""
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setHighlight(savedCurrent?.highlight || "");
    setNoteForNextWeek(savedCurrent?.noteForNextWeek || "");
  }, [savedCurrent?.highlight, savedCurrent?.noteForNextWeek, report.currentWeek.weekKey]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(false);
    try {
      await saveWeeklyReview({
        weekKey: report.currentWeek.weekKey,
        startKey: report.currentWeek.startKey,
        endKey: report.currentWeek.endKey,
        highlight: highlight.trim(),
        noteForNextWeek: noteForNextWeek.trim(),
      });
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="Weekly review and insights"
      className="min-w-0 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <BarChart3 className="h-4 w-4 shrink-0 text-[var(--tone-sky)]" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Weekly Review &amp; Insights ({report.currentWeek.weekKey})
            </h2>
            {report.trendDeltaPercent !== null && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                  report.trendDirection === "up"
                    ? "border-emerald-500/40 bg-emerald-500/15 text-[var(--tone-green)]"
                    : report.trendDirection === "down"
                    ? "border-amber-500/40 bg-amber-500/15 text-[var(--tone-amber)]"
                    : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                }`}
              >
                {report.trendDirection === "up" ? (
                  <ArrowUpRight className="h-3 w-3" />
                ) : report.trendDirection === "down" ? (
                  <ArrowDownRight className="h-3 w-3" />
                ) : (
                  <Minus className="h-3 w-3" />
                )}
                {report.trendDeltaPercent > 0 ? "+" : ""}
                {report.trendDeltaPercent}% vs last week
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {report.summaryText}
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 text-xs sm:flex sm:w-auto sm:shrink-0">
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-center">
            <span className="block text-[10px] text-[var(--text-secondary)]">
              This Week
            </span>
            <span className="font-mono-num font-bold text-[var(--text-primary)]">
              {report.currentWeek.completionPercent}%
            </span>
          </div>
          <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-center">
            <span className="block text-[10px] text-[var(--text-secondary)]">
              Tasks Done
            </span>
            <span className="font-mono-num font-bold text-[var(--tone-green)]">
              {report.currentWeek.tasksCompleted}
            </span>
          </div>
        </div>
      </div>

      {/* Consistency by Weekday (Mon-Sun over last 8 weeks) */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 sm:p-3.5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              Consistency by Weekday (8-week rolling)
            </h3>
            {report.bestWeekday && (
              <span className="text-[11px] text-[var(--tone-green)]">
                Best: {report.bestWeekday.shortLabel} (
                {report.bestWeekday.ratePercent}%)
              </span>
            )}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {report.weekdayStats.map((day) => {
              const isBest =
                report.bestWeekday?.dayIndex === day.dayIndex &&
                day.dueUnits > 0;
              const isWeakest =
                report.weakestWeekday?.dayIndex === day.dayIndex &&
                day.dueUnits > 0;
              return (
                <div
                  key={day.dayIndex}
                  className="flex flex-col items-center gap-1.5"
                >
                  <div className="flex h-20 w-full items-end justify-center rounded-lg bg-[var(--bg-surface)] p-1">
                    <div
                      title={`${day.fullLabel}: ${day.completedUnits}/${day.dueUnits} (${day.ratePercent}%)`}
                      className={`w-full max-w-[20px] rounded-sm transition-all ${
                        isWeakest
                          ? "bg-amber-500/80"
                          : isBest
                          ? "bg-emerald-500"
                          : "bg-sky-500/80"
                      }`}
                      style={{
                        height: `${Math.max(day.dueUnits > 0 ? 8 : 0, day.ratePercent)}%`,
                      }}
                    />
                  </div>
                  <span className="font-mono-num text-[10px] font-semibold text-[var(--text-primary)]">
                    {day.ratePercent}%
                  </span>
                  <span className="text-[10px] text-[var(--text-secondary)]">
                    {day.shortLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Streak breaks & bottleneck habits */}
        <div className="space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5">
          <div>
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <AlertTriangle className="h-3.5 w-3.5 text-[var(--tone-amber)]" />
              Recent Streak Breaks &amp; Focus Areas
            </h3>
            {report.recentStreakBreaks.length === 0 ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-[var(--tone-green)]">
                <Sparkles className="h-3.5 w-3.5" />
                Zero unexcused streak breaks across the last 14 days!
              </p>
            ) : (
              <ul className="mt-2 space-y-2 sm:space-y-1.5">
                {report.recentStreakBreaks.slice(0, 4).map((brk) => (
                  <li
                    key={brk.dateKey}
                    className="flex flex-col gap-0.5 text-[11px] sm:flex-row sm:items-start sm:justify-between sm:gap-2"
                  >
                    <span className="shrink-0 font-medium text-[var(--text-secondary)]">
                      {brk.weekdayLabel} · {formatShortDate(brk.dateKey)}
                    </span>
                    <span className="min-w-0 text-[var(--text-primary)] sm:truncate sm:text-right">
                      Missed:{" "}
                      {brk.missedHabits.map((h) => h.title).join(", ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {report.bottlenecks.length > 0 && (
            <div className="border-t border-[var(--border-default)] pt-2.5">
              <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                Most Missed (Last 28 Days)
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {report.bottlenecks.map((b) => (
                  <span
                    key={b.habitId}
                    className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
                  >
                    {b.title}:{" "}
                    <strong className="text-[var(--tone-amber)]">
                      {b.consistencyPercent}%
                    </strong>{" "}
                    ({b.missedUnits} missed)
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Carry-over note from last week + Note for Next Week form */}
      <form
        onSubmit={handleSave}
        className="mt-4 space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5"
      >
        {savedPrevious?.noteForNextWeek && (
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs">
            <span className="font-semibold text-[var(--tone-sky)]">
              Carry-over note from {savedPrevious.weekKey}:{" "}
            </span>
            <span className="text-[var(--text-primary)]">
              {savedPrevious.noteForNextWeek}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="weekly-highlight"
              className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]"
            >
              <BookMarked className="h-3.5 w-3.5" />
              Weekly Highlight ({report.currentWeek.weekKey})
            </label>
            <input
              id="weekly-highlight"
              type="text"
              maxLength={500}
              value={highlight}
              onChange={(e) => setHighlight(e.target.value)}
              placeholder="Biggest win or lesson this week..."
              className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="weekly-next-note"
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              Note for Next Week
            </label>
            <input
              id="weekly-next-note"
              type="text"
              maxLength={2000}
              value={noteForNextWeek}
              onChange={(e) => setNoteForNextWeek(e.target.value)}
              placeholder="One adjustment to protect streaks next week..."
              className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[11px] text-[var(--text-secondary)]">
            {savedNotice ? (
              <span className="inline-flex items-center gap-1 text-[var(--tone-green)]">
                <Check className="h-3.5 w-3.5" />
                Saved locally &amp; synced to {report.currentWeek.weekKey}
              </span>
            ) : savedCurrent?.updatedAt ? (
              `Last saved for ${report.currentWeek.weekKey}`
            ) : (
              "Calculated purely from your personal tracker data"
            )}
          </span>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[38px] w-full shrink-0 whitespace-nowrap rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60 sm:w-auto"
          >
            {saving ? "Saving..." : "Save Weekly Note"}
          </button>
        </div>
      </form>
    </section>
  );
}
