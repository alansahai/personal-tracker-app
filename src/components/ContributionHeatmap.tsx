"use client";

import React, { useMemo, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import {
  formatDisplayDate,
  getYearCalendarWeeks,
  parseLocalDateKey,
  toLocalDateKey,
} from "@/lib/dates";
import {
  computeDayLevel,
  deriveHabitLogStatus,
  isHabitActiveOnDate,
} from "@/lib/scoring";
import { HEATMAP_THEMES } from "@/lib/themes";
import { ModalDialog } from "./ModalDialog";
import { Calendar, CheckCircle2, Sparkles } from "lucide-react";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function ContributionHeatmap({
  year,
  onYearChange,
}: {
  year: number;
  onYearChange: (y: number) => void;
}) {
  const { habits, logsByDate, profile, availableYears } = useTracker();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<{
    dateKey: string;
    completed: number;
    total: number;
    stretch: number;
  } | null>(null);

  const theme =
    HEATMAP_THEMES[profile.heatmapTheme] || HEATMAP_THEMES["github-green"];
  const weeks = useMemo(() => getYearCalendarWeeks(year), [year]);
  const todayKey = toLocalDateKey(new Date());

  const monthMarkers = useMemo(() => {
    const markers: { label: string; weekIndex: number }[] = [];
    let lastMonth = -1;
    weeks.forEach((week, idx) => {
      const firstValid = week.find((d) => d !== null);
      if (!firstValid) return;
      const m = parseLocalDateKey(firstValid).getMonth();
      if (m !== lastMonth) {
        markers.push({ label: MONTHS[m], weekIndex: idx });
        lastMonth = m;
      }
    });
    return markers;
  }, [weeks]);

  const totalYearlyCheckIns = useMemo(() => {
    let count = 0;
    const prefix = `${year}-`;
    for (const dk of Object.keys(logsByDate)) {
      if (!dk.startsWith(prefix)) continue;
      count += computeDayLevel(dk, habits, logsByDate).completedCount;
    }
    return count;
  }, [year, habits, logsByDate]);

  const selectedDayHabits = useMemo(() => {
    if (!selectedDate) return [];
    const dayEntries = logsByDate[selectedDate] || {};
    return habits.filter(
      (h) => isHabitActiveOnDate(h, selectedDate) || Boolean(dayEntries[h.id])
    );
  }, [selectedDate, habits, logsByDate]);

  return (
    <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold sm:text-base">
            <span className="font-mono-num">{totalYearlyCheckIns}</span>{" "}
            contributions in {year}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {hoveredInfo
              ? `${formatDisplayDate(hoveredInfo.dateKey)}: ${hoveredInfo.completed}/${hoveredInfo.total} habits${
                  hoveredInfo.stretch > 0
                    ? ` · ${hoveredInfo.stretch} stretch`
                    : ""
                }`
              : "Tap any square to inspect that day's log"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {availableYears.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => onYearChange(y)}
              className={`rounded-lg px-2.5 py-1 font-mono-num text-xs font-medium transition ${
                year === y
                  ? "bg-emerald-600 text-white"
                  : "border border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {y}
            </button>
          ))}
        </div>
      </div>

      <div className="heatmap-scroll overflow-x-auto pb-2">
        <div className="inline-block min-w-full">
          <div className="relative mb-1.5 ml-8 h-4 text-[10px] text-[var(--text-secondary)]">
            {monthMarkers.map((m) => (
              <span
                key={`${m.label}-${m.weekIndex}`}
                className="absolute top-0"
                style={{ left: `${m.weekIndex * 14}px` }}
              >
                {m.label}
              </span>
            ))}
          </div>

          <div className="flex gap-1.5">
            <div className="grid grid-rows-7 gap-[3px] pr-1 text-[10px] leading-[11px] text-[var(--text-secondary)]">
              <span className="h-[11px]" />
              <span className="h-[11px]">Mon</span>
              <span className="h-[11px]" />
              <span className="h-[11px]">Wed</span>
              <span className="h-[11px]" />
              <span className="h-[11px]">Fri</span>
              <span className="h-[11px]" />
            </div>

            <div className="flex gap-[3px]">
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="grid grid-rows-7 gap-[3px]">
                  {week.map((dateKey, dIdx) => {
                    if (!dateKey) {
                      return (
                        <span
                          key={`empty-${wIdx}-${dIdx}`}
                          className="h-[11px] w-[11px]"
                        />
                      );
                    }
                    const stats = computeDayLevel(dateKey, habits, logsByDate);
                    const isToday = dateKey === todayKey;
                    const bg = theme.levels[stats.level];

                    return (
                      <button
                        key={dateKey}
                        type="button"
                        onClick={() => setSelectedDate(dateKey)}
                        onMouseEnter={() =>
                          setHoveredInfo({
                            dateKey,
                            completed: stats.completedCount,
                            total: stats.totalActive,
                            stretch: stats.stretchCount,
                          })
                        }
                        onMouseLeave={() => setHoveredInfo(null)}
                        aria-label={`${formatDisplayDate(dateKey)}: ${stats.completedCount} of ${stats.totalActive} habits`}
                        className={`h-[11px] w-[11px] rounded-[2px] border transition-transform hover:scale-125 ${
                          isToday
                            ? "border-[var(--text-primary)] ring-1 ring-emerald-400/60"
                            : "border-[var(--border-muted)]/60"
                        }`}
                        style={{ backgroundColor: bg }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
        <span>Minimum = standard · Stretch = max intensity</span>
        <div className="flex items-center gap-1">
          <span>Less</span>
          {theme.levels.map((color, idx) => (
            <span
              key={idx}
              className="h-[11px] w-[11px] rounded-[2px] border border-[var(--border-muted)]/60"
              style={{ backgroundColor: color }}
            />
          ))}
          <span>More</span>
        </div>
      </div>

      <ModalDialog
        open={selectedDate !== null}
        onClose={() => setSelectedDate(null)}
        title={
          selectedDate
            ? `Activity · ${formatDisplayDate(selectedDate)}`
            : "Day Details"
        }
      >
        {selectedDate && (
          <div className="space-y-3">
            {selectedDayHabits.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No habits active on {selectedDate}.
              </p>
            ) : (
              selectedDayHabits.map((habit) => {
                const entry = logsByDate[selectedDate]?.[habit.id];
                const minSnap = entry?.minTargetSnapshot ?? habit.minTarget;
                const status = entry
                  ? deriveHabitLogStatus(entry)
                  : { completed: false, stretched: false };

                return (
                  <div
                    key={habit.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <CheckCircle2
                          className={`h-4 w-4 shrink-0 ${
                            status.completed
                              ? "text-emerald-400"
                              : "text-[var(--text-secondary)]/40"
                          }`}
                        />
                        <span className="text-sm font-medium">
                          {habit.title}
                        </span>
                        {status.stretched && habit.type !== "boolean" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                            <Sparkles className="h-2.5 w-2.5" />
                            Stretch
                          </span>
                        )}
                      </div>
                      {entry?.note && (
                        <p className="mt-1 pl-6 text-xs text-[var(--text-secondary)]">
                          Note: {entry.note}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 text-right font-mono-num text-xs">
                      {habit.type === "boolean" ? (
                        <span
                          className={
                            status.completed
                              ? "text-emerald-400"
                              : "text-[var(--text-secondary)]"
                          }
                        >
                          {status.completed ? "Done" : "Missed"}
                        </span>
                      ) : (
                        <span
                          className={
                            status.completed
                              ? "text-emerald-400"
                              : "text-[var(--text-secondary)]"
                          }
                        >
                          {entry?.value ?? 0} / {minSnap} {habit.unit}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            <div className="flex items-center justify-end gap-2 pt-2 text-xs text-[var(--text-secondary)]">
              <Calendar className="h-3.5 w-3.5" />
              <span>Date Key: {selectedDate}</span>
            </div>
          </div>
        )}
      </ModalDialog>
    </section>
  );
}
