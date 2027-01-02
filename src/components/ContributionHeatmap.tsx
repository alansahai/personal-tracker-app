"use client";

import React, { useMemo, useRef, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import {
  addCalendarDays,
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
import {
  HEATMAP_LEVEL_DEFINITIONS,
  HEATMAP_THEMES,
} from "@/lib/themes";
import { Habit, MAX_REST_DAYS_PER_MONTH } from "@/types/tracker";
import { ModalDialog } from "./ModalDialog";
import { DailyJournalEditor } from "./DailyJournalEditor";
import { HabitLogEditorModal } from "./HabitLogEditorModal";
import {
  Calendar,
  CheckCircle2,
  Edit3,
  Minus,
  MoonStar,
  Plus,
  Sparkles,
} from "lucide-react";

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
  const {
    habits,
    logsByDate,
    restDays,
    restDaysByDate,
    dayNotes,
    toggleRestDay,
    setHabitLogValue,
    incrementHabitLogValue,
    profile,
    availableYears,
  } = useTracker();
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [editingLogHabit, setEditingLogHabit] = useState<Habit | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<{
    dateKey: string;
    level: number;
    completed: number;
    total: number;
    stretch: number;
    isRestDay: boolean;
    hasJournal: boolean;
  } | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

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
      count += computeDayLevel(dk, habits, logsByDate, restDaysByDate)
        .completedCount;
    }
    return count;
  }, [year, habits, logsByDate, restDaysByDate]);

  const selectedDayHabits = useMemo(() => {
    if (!selectedDate) return [];
    const dayEntries = logsByDate[selectedDate] || {};
    return habits.filter(
      (h) => isHabitActiveOnDate(h, selectedDate) || Boolean(dayEntries[h.id])
    );
  }, [selectedDate, habits, logsByDate]);

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    dateKey: string
  ) => {
    let delta = 0;
    if (e.key === "ArrowLeft") delta = -7;
    else if (e.key === "ArrowRight") delta = 7;
    else if (e.key === "ArrowUp") delta = -1;
    else if (e.key === "ArrowDown") delta = 1;
    if (delta === 0) return;
    e.preventDefault();
    const targetKey = addCalendarDays(dateKey, delta);
    const btn = gridRef.current?.querySelector<HTMLButtonElement>(
      `button[data-hm-date="${targetKey}"]`
    );
    btn?.focus();
  };

  const selectedMonthRestCount = selectedDate
    ? restDays.filter((r) => r.date.startsWith(selectedDate.slice(0, 7))).length
    : 0;

  return (
    <section className="min-w-0 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold sm:text-base">
            <span className="font-mono-num">{totalYearlyCheckIns}</span>{" "}
            contributions in {year}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {hoveredInfo
              ? `${formatDisplayDate(hoveredInfo.dateKey)} · Level ${hoveredInfo.level}${
                  hoveredInfo.isRestDay ? " (Rest Day)" : ""
                }: ${hoveredInfo.completed}/${hoveredInfo.total} due habits${
                  hoveredInfo.stretch > 0
                    ? ` · ${hoveredInfo.stretch} stretch`
                    : ""
                }${hoveredInfo.hasJournal ? " · Journal" : ""}`
              : "Tap or arrow-navigate any square to inspect that day's log & journal"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {availableYears.map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => onYearChange(y)}
              className={`min-h-[32px] rounded-lg px-3 py-1 font-mono-num text-xs font-medium transition ${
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

      <div
        ref={gridRef}
        tabIndex={0}
        role="region"
        aria-label={`${year} habit contribution heatmap`}
        className="heatmap-scroll overflow-x-auto pb-2 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--tone-sky)]"
      >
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

          <div className="flex gap-1.5" role="grid" aria-label={`${year} habit contribution grid`}>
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
                    const stats = computeDayLevel(
                      dateKey,
                      habits,
                      logsByDate,
                      restDaysByDate
                    );
                    const isToday = dateKey === todayKey;
                    const hasJournal = Boolean(dayNotes[dateKey]);
                    const bg = stats.isRestDay
                      ? "var(--hm-rest)"
                      : theme.levels[stats.level];

                    return (
                      <button
                        key={dateKey}
                        type="button"
                        data-hm-date={dateKey}
                        onClick={() => setSelectedDate(dateKey)}
                        onKeyDown={(e) => handleCellKeyDown(e, dateKey)}
                        onMouseEnter={() =>
                          setHoveredInfo({
                            dateKey,
                            level: stats.level,
                            completed: stats.completedCount,
                            total: stats.totalActive,
                            stretch: stats.stretchCount,
                            isRestDay: stats.isRestDay,
                            hasJournal,
                          })
                        }
                        onMouseLeave={() => setHoveredInfo(null)}
                        aria-label={`${formatDisplayDate(dateKey)}: Level ${stats.level}${
                          stats.isRestDay ? ", Rest Day" : ""
                        }${hasJournal ? ", Journal note" : ""}, ${stats.completedCount} of ${stats.totalActive} due habits`}
                        className={`relative flex h-[11px] w-[11px] items-center justify-center rounded-[2px] border text-[7px] font-bold transition-transform hover:scale-125 focus-visible:outline-2 focus-visible:outline-[var(--tone-sky)] ${
                          isToday
                            ? "border-[var(--text-primary)] ring-1 ring-[var(--tone-green)]"
                            : stats.isRestDay
                            ? "border-[var(--hm-rest-border)] text-[var(--hm-rest-border)]"
                            : hasJournal
                            ? "border-[var(--tone-sky)]"
                            : stats.level === 4
                            ? "border-[var(--text-primary)]/40"
                            : "border-[var(--border-muted)]/80"
                        }`}
                        style={{ backgroundColor: bg }}
                      >
                        {stats.isRestDay ? (
                          <span aria-hidden="true">R</span>
                        ) : stats.level === 4 ? (
                          <span
                            aria-hidden="true"
                            className="h-[3px] w-[3px] rounded-full bg-white/85"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Explicit Level 0-4 Legend (with non-color cues) */}
      <div className="mt-3 space-y-2 border-t border-[var(--border-muted)] pt-3 text-[11px] text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            {HEATMAP_LEVEL_DEFINITIONS.map((def) => (
              <span
                key={def.level}
                className="inline-flex items-center gap-1"
                title={def.description}
              >
                <span
                  className="inline-flex h-3 w-3 items-center justify-center rounded-[2px] border border-[var(--border-default)]"
                  style={{ backgroundColor: theme.levels[def.level] }}
                >
                  {def.level === 4 && (
                    <span className="h-[3px] w-[3px] rounded-full bg-white/90" />
                  )}
                </span>
                <span className="font-mono-num text-[10px]">
                  L{def.level}
                </span>
              </span>
            ))}
            <span
              className="inline-flex items-center gap-1"
              title="Rest Day (R): bounded streak-preserving day"
            >
              <span
                className="inline-flex h-3 w-3 items-center justify-center rounded-[2px] border border-[var(--hm-rest-border)] text-[8px] font-bold text-[var(--hm-rest-border)]"
                style={{ backgroundColor: "var(--hm-rest)" }}
              >
                R
              </span>
              <span className="text-[10px]">Rest</span>
            </span>
          </div>
          <span className="text-[10px]">
            L0=0% · L1=&lt;50% · L2=50–99% · L3=100% min · L4=Stretch (dot)
          </span>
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
            {/* Rest Day Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <MoonStar className="h-4 w-4 text-[var(--tone-sky)]" />
                <span>
                  {restDaysByDate[selectedDate]
                    ? "Rest Day active (streak preserved)"
                    : `Rest Days used this month: ${selectedMonthRestCount}/${MAX_REST_DAYS_PER_MONTH}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => toggleRestDay(selectedDate).catch(() => {})}
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium hover:border-[var(--tone-sky)]"
              >
                {restDaysByDate[selectedDate]
                  ? "Remove Rest Day"
                  : "Mark Rest Day"}
              </button>
            </div>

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
                const currentVal = entry?.value ?? 0;

                return (
                  <div
                    key={habit.id}
                    className="flex flex-col gap-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CheckCircle2
                          className={`h-4 w-4 shrink-0 ${
                            status.completed
                              ? "text-[var(--tone-green)]"
                              : "text-[var(--text-secondary)]/40"
                          }`}
                        />
                        <span className="text-sm font-medium">
                          {habit.title}
                        </span>
                        {status.stretched && habit.type !== "boolean" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--tone-green)]">
                            <Sparkles className="h-2.5 w-2.5" />
                            Stretch
                          </span>
                        )}
                      </div>
                      <p className="mt-1 pl-6 font-mono-num text-xs text-[var(--text-secondary)]">
                        {habit.type === "boolean"
                          ? status.completed
                            ? "Status: Done"
                            : "Status: Missed / Not Done"
                          : `Logged: ${currentVal} / ${minSnap} ${habit.unit}`}
                      </p>
                      {entry?.note && (
                        <p className="mt-1 pl-6 text-xs text-[var(--text-secondary)]">
                          Note: {entry.note}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 pl-6 sm:pl-0">
                      {habit.type === "boolean" ? (
                        <button
                          type="button"
                          onClick={() =>
                            setHabitLogValue(
                              selectedDate,
                              habit,
                              status.completed ? 0 : 1,
                              entry?.note || ""
                            ).catch(() => {})
                          }
                          className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                            status.completed
                              ? "bg-emerald-600 text-white hover:bg-emerald-500"
                              : "border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-emerald-500/50"
                          }`}
                        >
                          {status.completed ? "Done" : "Mark Done"}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setHabitLogValue(
                                selectedDate,
                                habit,
                                Math.max(0, currentVal - 1),
                                entry?.note
                              ).catch(() => {})
                            }
                            disabled={currentVal <= 0}
                            aria-label={`Decrease ${habit.title} on ${selectedDate} by 1`}
                            className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-amber-500/50 hover:text-[var(--text-primary)] disabled:opacity-40"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              incrementHabitLogValue(
                                selectedDate,
                                habit,
                                1
                              ).catch(() => {})
                            }
                            aria-label={`Increase ${habit.title} on ${selectedDate} by 1`}
                            className="flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--tone-green)] hover:border-emerald-500/50"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => setEditingLogHabit(habit)}
                        aria-label={`Edit log for ${habit.title} on ${selectedDate}`}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:border-emerald-500/50 hover:text-[var(--text-primary)]"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit
                      </button>
                    </div>
                  </div>
                );
              })
            )}

            <DailyJournalEditor dateKey={selectedDate} />

            <div className="flex items-center justify-end gap-2 pt-2 text-xs text-[var(--text-secondary)]">
              <Calendar className="h-3.5 w-3.5" />
              <span>Date Key: {selectedDate}</span>
            </div>
          </div>
        )}
      </ModalDialog>

      <HabitLogEditorModal
        habit={editingLogHabit}
        dateKey={selectedDate || todayKey}
        existingLog={
          selectedDate && editingLogHabit
            ? logsByDate[selectedDate]?.[editingLogHabit.id]
            : undefined
        }
        onClose={() => setEditingLogHabit(null)}
        onSave={async (dk, h, val, note) => setHabitLogValue(dk, h, val, note)}
      />
    </section>
  );
}
