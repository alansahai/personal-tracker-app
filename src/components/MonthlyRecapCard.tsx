"use client";

import React, { useEffect, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { computeMonthlyRecap } from "@/lib/scoring";
import { Award, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";

export function MonthlyRecapCard({ year }: { year: number }) {
  const { habits, logsByDate, restDaysByDate, tasks } = useTracker();
  const [monthIdx, setMonthIdx] = useState<number>(() => {
    const now = new Date();
    return year === now.getFullYear() ? now.getMonth() : 0;
  });

  useEffect(() => {
    const now = new Date();
    setMonthIdx(year === now.getFullYear() ? now.getMonth() : 0);
  }, [year]);

  const recap = computeMonthlyRecap(
    year,
    monthIdx,
    habits,
    logsByDate,
    tasks,
    undefined,
    restDaysByDate
  );

  const prevMonth = () => setMonthIdx((m) => (m === 0 ? 11 : m - 1));
  const nextMonth = () => setMonthIdx((m) => (m === 11 ? 0 : m + 1));

  return (
    <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-[var(--tone-green)]" />
          <h2 className="text-sm font-semibold">Monthly Recap</h2>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={prevMonth}
            aria-label="Previous month"
            className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[var(--border-default)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[110px] text-center text-xs font-medium">
            {recap.monthLabel}
          </span>
          <button
            type="button"
            onClick={nextMonth}
            aria-label="Next month"
            className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[var(--border-default)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
          <p className="text-[11px] text-[var(--text-secondary)]">
            Consistency
          </p>
          <p className="mt-1 font-mono-num text-xl font-bold text-[var(--tone-green)]">
            {recap.consistencyPct}%
          </p>
          <p className="font-mono-num text-[11px] text-[var(--text-secondary)]">
            {recap.activeDays}/{recap.elapsedDays} elapsed ({recap.daysInMonth}d)
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
          <p className="text-[11px] text-[var(--text-secondary)]">
            Habit Commits
          </p>
          <p className="mt-1 font-mono-num text-xl font-bold">
            {recap.totalHabitCheckIns}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            completed logs
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
          <p className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
            <Sparkles className="h-3 w-3 text-[var(--tone-amber)]" />
            Stretch Hits
          </p>
          <p className="mt-1 font-mono-num text-xl font-bold text-[var(--tone-amber)]">
            {recap.stretchHits}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            beyond minimum
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
          <p className="text-[11px] text-[var(--text-secondary)]">
            Tasks Shipped
          </p>
          <p className="mt-1 font-mono-num text-xl font-bold text-[var(--tone-sky)]">
            {recap.tasksCompleted}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            planner deadlines
          </p>
        </div>
      </div>
    </section>
  );
}
