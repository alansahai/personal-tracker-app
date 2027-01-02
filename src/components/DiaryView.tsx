"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import {
  addCalendarDays,
  formatDisplayDate,
  formatShortDate,
  toLocalDateKey,
} from "@/lib/dates";
import {
  collectDiaryTags,
  countDiaryWords,
  DIARY_PROMPTS,
  filterDiaryEntries,
  getDayCompletedSnapshot,
  getMonthCalendarCells,
  getOnThisDayEntries,
} from "@/lib/diary";
import {
  formatCalendarEventTimeRange,
  getCalendarEventsForDate,
} from "@/lib/calendar-events";
import { JournalMood } from "@/types/tracker";
import { MOOD_OPTIONS } from "./DailyJournalEditor";
import { PageBanner } from "./PageBanner";
import {
  BookOpen,
  Cake,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FolderGit2,
  History,
  List,
  MoonStar,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";

function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}`;
}

function formatMonthTitle(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function DiaryView() {
  const {
    dayNotes,
    saveDayNote,
    habits,
    logsByDate,
    tasks,
    projects,
    calendarEvents,
    restDaysByDate,
    selectedYear,
    setSelectedYear,
    syncStatus,
  } = useTracker();

  const todayKey = toLocalDateKey(new Date());
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
  const [calendarMonth, setCalendarMonth] = useState(() =>
    todayKey.slice(0, 7)
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [tagFilter, setTagFilter] = useState<string | null>(null);

  // Local editor draft state for `selectedDate`
  const existingEntry = dayNotes[selectedDate];
  const [title, setTitle] = useState(existingEntry?.title || "");
  const [note, setNote] = useState(existingEntry?.note || "");
  const [mood, setMood] = useState<JournalMood | null>(
    existingEntry?.mood ?? null
  );
  const [tags, setTags] = useState<string[]>(existingEntry?.tags || []);
  const [prompt, setPrompt] = useState(existingEntry?.prompt || "");
  const [newTagInput, setNewTagInput] = useState("");
  const [saveState, setSaveState] = useState<
    "saved" | "dirty" | "saving"
  >("saved");
  const [promptIdx, setPromptIdx] = useState(0);

  const hydratedDateRef = useRef(selectedDate);
  const dirtyRef = useRef(false);

  // Re-hydrate editor draft only when date switches or untouched remote doc updates
  useEffect(() => {
    const doc = dayNotes[selectedDate];
    if (hydratedDateRef.current !== selectedDate || !dirtyRef.current) {
      hydratedDateRef.current = selectedDate;
      dirtyRef.current = false;
      setTitle(doc?.title || "");
      setNote(doc?.note || "");
      setMood(doc?.mood ?? null);
      setTags(doc?.tags || []);
      setPrompt(doc?.prompt || "");
      setSaveState("saved");
    }
  }, [selectedDate, dayNotes]);

  const commitDraft = useCallback(
    async (dateKey: string) => {
      if (!dirtyRef.current) return;
      setSaveState("saving");
      try {
        await saveDayNote(dateKey, note, mood, {
          title,
          tags,
          prompt,
        });
        dirtyRef.current = false;
        setSaveState("saved");
      } catch {
        // Global error banner displays error; keep dirty state so user doesn't lose text
        setSaveState("dirty");
      }
    },
    [saveDayNote, note, mood, title, tags, prompt]
  );

  // Debounced autosave (850ms)
  useEffect(() => {
    if (!dirtyRef.current) return;
    const timer = setTimeout(() => {
      commitDraft(selectedDate);
    }, 850);
    return () => clearTimeout(timer);
  }, [selectedDate, title, note, mood, tags, prompt, commitDraft]);

  const selectDateSafe = async (nextDate: string) => {
    if (nextDate === selectedDate) return;
    if (dirtyRef.current) {
      await commitDraft(selectedDate);
    }
    setSelectedDate(nextDate);
    setCalendarMonth(nextDate.slice(0, 7));
  };

  const markDirty = () => {
    dirtyRef.current = true;
    setSaveState("dirty");
  };

  const handleAddTag = () => {
    const clean = newTagInput.trim().toLowerCase().slice(0, 40);
    if (!clean) return;
    if (!tags.includes(clean) && tags.length < 15) {
      setTags((prev) => [...prev, clean]);
      markDirty();
    }
    setNewTagInput("");
  };

  const handleUsePrompt = () => {
    const nextPrompt = DIARY_PROMPTS[promptIdx % DIARY_PROMPTS.length];
    setPromptIdx((i) => (i + 1) % DIARY_PROMPTS.length);
    setPrompt(nextPrompt);
    markDirty();
  };

  const handleDeleteEntry = async () => {
    dirtyRef.current = false;
    setTitle("");
    setNote("");
    setMood(null);
    setTags([]);
    setPrompt("");
    setSaveState("saved");
    await saveDayNote(selectedDate, "", null, { clearAll: true });
  };

  const calendarCells = useMemo(
    () => getMonthCalendarCells(calendarMonth),
    [calendarMonth]
  );
  const calendarIndicatorsByDate = useMemo(() => {
    const map = new Map<
      string,
      { hasBirthday: boolean; hasHoliday: boolean; hasEvent: boolean }
    >();
    for (const cellKey of calendarCells) {
      if (!cellKey) continue;
      const items = getCalendarEventsForDate(calendarEvents, cellKey);
      if (items.length === 0) continue;
      map.set(cellKey, {
        hasBirthday: items.some((e) => e.isBirthday),
        hasHoliday: items.some((e) => Boolean(e.isHoliday) && !e.isBirthday),
        hasEvent: items.some((e) => !e.isBirthday && !e.isHoliday),
      });
    }
    return map;
  }, [calendarCells, calendarEvents]);
  const allTags = useMemo(() => collectDiaryTags(dayNotes), [dayNotes]);
  const listEntries = useMemo(
    () => filterDiaryEntries(dayNotes, { query: searchQuery, tag: tagFilter }),
    [dayNotes, searchQuery, tagFilter]
  );
  const onThisDay = useMemo(
    () => getOnThisDayEntries(dayNotes, selectedDate),
    [dayNotes, selectedDate]
  );

  const daySnapshot = useMemo(
    () =>
      getDayCompletedSnapshot(selectedDate, habits, logsByDate, tasks, projects),
    [selectedDate, habits, logsByDate, tasks, projects]
  );

  const selectedDateYear = Number(selectedDate.slice(0, 4));
  const habitLogsInScope =
    selectedDateYear >= selectedYear - 1 && selectedDateYear <= selectedYear;

  const wordCount = countDiaryWords(note);

  return (
    <div className="space-y-5">
      <PageBanner
        title="Personal Diary"
        subtitle="Long-form daily reflections with autosave, tags, prompts, On This Day memories, and completed habit/task context."
        icon={
          <BookOpen className="h-4 w-4 shrink-0 text-[var(--tone-sky)]" />
        }
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="inline-flex rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("calendar")}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                  viewMode === "calendar"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <Calendar className="h-3.5 w-3.5" />
                Calendar
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                  viewMode === "list"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                List ({listEntries.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => selectDateSafe(todayKey)}
              className="min-h-[36px] rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Today
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr] xl:grid-cols-[300px_1fr_290px]">
        {/* Left Navigation Panel: Calendar or Searchable List + On This Day */}
        <aside className="space-y-4">
          {viewMode === "calendar" ? (
            <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setCalendarMonth((m) => shiftMonthKey(m, -1))}
                  aria-label="Previous diary month"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-emerald-500/40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-xs font-bold">
                  {formatMonthTitle(calendarMonth)}
                </span>
                <button
                  type="button"
                  onClick={() => setCalendarMonth((m) => shiftMonthKey(m, 1))}
                  aria-label="Next diary month"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-emerald-500/40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-medium text-[var(--text-secondary)]">
                {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
                  <span key={d}>{d}</span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {calendarCells.map((cellKey, idx) => {
                  if (!cellKey) {
                    return <span key={`empty-${idx}`} className="h-9" />;
                  }
                  const hasEntry = Boolean(dayNotes[cellKey]);
                  const calInd = calendarIndicatorsByDate.get(cellKey);
                  const isSelected = cellKey === selectedDate;
                  const isToday = cellKey === todayKey;
                  const dayNum = Number(cellKey.slice(8));
                  const moodEmoji = dayNotes[cellKey]?.mood
                    ? MOOD_OPTIONS.find((m) => m.id === dayNotes[cellKey]?.mood)
                        ?.emoji
                    : null;

                  return (
                    <button
                      key={cellKey}
                      type="button"
                      onClick={() => selectDateSafe(cellKey)}
                      aria-label={`Diary ${cellKey}${
                        hasEntry ? ", has entry" : ""
                      }${
                        calInd
                          ? calInd.hasBirthday
                            ? ", birthday"
                            : calInd.hasHoliday
                            ? ", festival/holiday"
                            : ", calendar event"
                          : ""
                      }`}
                      aria-current={isSelected ? "date" : undefined}
                      className={`relative flex h-9 flex-col items-center justify-center rounded-lg border font-mono-num text-xs transition ${
                        isSelected
                          ? "border-emerald-500 bg-emerald-500/20 font-bold text-[var(--tone-green)]"
                          : hasEntry
                          ? "border-[var(--border-default)] bg-[var(--bg-canvas)] font-semibold text-[var(--text-primary)] hover:border-sky-500/50"
                          : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)]"
                      } ${isToday && !isSelected ? "ring-1 ring-[var(--tone-sky)]" : ""}`}
                    >
                      <span className="leading-none">{dayNum}</span>
                      {(hasEntry || calInd) && (
                        <span
                          aria-hidden="true"
                          className="mt-0.5 flex items-center gap-0.5 text-[8px] leading-none"
                        >
                          {hasEntry && <span>{moodEmoji || "•"}</span>}
                          {calInd && (
                            <span
                              className={`inline-block h-1.5 w-1.5 rounded-full ${
                                calInd.hasBirthday
                                  ? "bg-[var(--tone-amber)]"
                                  : calInd.hasHoliday
                                  ? "bg-[var(--tone-green)]"
                                  : "bg-[var(--tone-sky)]"
                              }`}
                            />
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  aria-label="Search diary entries"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search entries, tags, prompts..."
                  className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)]"
                />
              </div>

              {allTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTagFilter(null)}
                    className={`rounded-lg px-2 py-0.5 text-[10px] font-medium ${
                      tagFilter === null
                        ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    All tags
                  </button>
                  {allTags.slice(0, 10).map((t) => (
                    <button
                      key={t.tag}
                      type="button"
                      onClick={() =>
                        setTagFilter((prev) =>
                          prev === t.tag ? null : t.tag
                        )
                      }
                      className={`rounded-lg border px-2 py-0.5 text-[10px] font-medium ${
                        tagFilter === t.tag
                          ? "border-sky-500/50 bg-sky-500/15 text-[var(--tone-sky)]"
                          : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                      }`}
                    >
                      #{t.tag} ({t.count})
                    </button>
                  ))}
                </div>
              )}

              <div className="max-h-80 space-y-2 overflow-y-auto pr-0.5">
                {listEntries.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[var(--text-secondary)]">
                    No matching diary entries.
                  </p>
                ) : (
                  listEntries.map((entry) => (
                    <button
                      key={entry.date}
                      type="button"
                      onClick={() => selectDateSafe(entry.date)}
                      className={`w-full rounded-xl border p-2.5 text-left transition ${
                        entry.date === selectedDate
                          ? "border-emerald-500/50 bg-emerald-500/10"
                          : "border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-[var(--text-secondary)]/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-mono-num font-semibold text-[var(--tone-sky)]">
                          {entry.date}
                        </span>
                        <span className="text-[10px] text-[var(--text-secondary)]">
                          {countDiaryWords(entry.note)}w
                        </span>
                      </div>
                      {entry.title && (
                        <p className="mt-0.5 truncate text-xs font-bold text-[var(--text-primary)]">
                          {entry.title}
                        </p>
                      )}
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                        {entry.note || "No body text"}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* On This Day */}
          <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <div className="mb-2 flex items-center gap-2">
              <History className="h-4 w-4 text-[var(--tone-amber)]" />
              <h2 className="text-xs font-semibold">
                On This Day ({selectedDate.slice(5)})
              </h2>
            </div>
            {onThisDay.length === 0 ? (
              <p className="text-[11px] text-[var(--text-secondary)]">
                No entries from previous years on {selectedDate.slice(5)} yet.
              </p>
            ) : (
              <div className="space-y-2">
                {onThisDay.map((past) => (
                  <button
                    key={past.date}
                    type="button"
                    onClick={() => selectDateSafe(past.date)}
                    className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-2.5 text-left hover:border-amber-500/40"
                  >
                    <p className="font-mono-num text-[11px] font-bold text-[var(--tone-amber)]">
                      {past.date}
                    </p>
                    {past.title && (
                      <p className="truncate text-xs font-semibold">
                        {past.title}
                      </p>
                    )}
                    <p className="line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                      {past.note}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Main Long-Form Diary Editor */}
        <section className="min-w-0 space-y-4 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-muted)] pb-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  selectDateSafe(addCalendarDays(selectedDate, -1))
                }
                aria-label="Previous day"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-emerald-500/40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div>
                <h2 className="text-sm font-bold sm:text-base">
                  {formatDisplayDate(selectedDate)}
                </h2>
                <p className="font-mono-num text-[10px] text-[var(--text-secondary)]">
                  {selectedDate} · {wordCount} words · {note.length}/25000 chars
                </p>
              </div>
              <button
                type="button"
                onClick={() => selectDateSafe(addCalendarDays(selectedDate, 1))}
                aria-label="Next day"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] hover:border-emerald-500/40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                aria-live="polite"
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  saveState === "saving"
                    ? "border-sky-500/40 bg-sky-500/10 text-[var(--tone-sky)]"
                    : saveState === "dirty"
                    ? "border-amber-500/40 bg-amber-500/10 text-[var(--tone-amber)]"
                    : "border-emerald-500/30 bg-emerald-500/10 text-[var(--tone-green)]"
                }`}
              >
                {saveState === "saving" ? (
                  <>
                    <RefreshCw className="h-3 w-3 animate-spin" />
                    Autosaving...
                  </>
                ) : saveState === "dirty" ? (
                  <>
                    <Clock className="h-3 w-3" />
                    Pending autosave
                  </>
                ) : syncStatus === "offline" ? (
                  <>
                    <Check className="h-3 w-3" />
                    Saved offline
                  </>
                ) : (
                  <>
                    <Check className="h-3 w-3" />
                    Autosaved
                  </>
                )}
              </span>

              {existingEntry && (
                <button
                  type="button"
                  onClick={handleDeleteEntry}
                  aria-label={`Delete diary entry for ${selectedDate}`}
                  className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[var(--tone-rose)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Mood + Optional Prompt */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Mood selector"
              >
                {MOOD_OPTIONS.map((opt) => {
                  const active = mood === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setMood(active ? null : opt.id);
                        markDirty();
                      }}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        active
                          ? "border-sky-500/50 bg-sky-500/15 text-[var(--tone-sky)]"
                          : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <span aria-hidden="true">{opt.emoji}</span>
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleUsePrompt}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--tone-amber)] hover:border-amber-500/40"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {prompt ? "Shuffle Prompt" : "Use Prompt"}
              </button>
            </div>

            {prompt && (
              <div className="flex items-start justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-[var(--tone-amber)]">
                <span>
                  <strong>Prompt:</strong> {prompt}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPrompt("");
                    markDirty();
                  }}
                  aria-label="Clear prompt"
                  className="shrink-0 hover:opacity-75"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Entry Headline */}
          <div>
            <label htmlFor="diary-title" className="sr-only">
              Entry headline (optional)
            </label>
            <input
              id="diary-title"
              type="text"
              maxLength={160}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                markDirty();
              }}
              placeholder="Optional entry title..."
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Long-Form Entry Body */}
          <div>
            <label htmlFor="diary-body" className="sr-only">
              Diary entry for {selectedDate}
            </label>
            <textarea
              id="diary-body"
              rows={12}
              maxLength={25000}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                markDirty();
              }}
              placeholder="Write freely about your day, decisions, thoughts, and lessons..."
              className="w-full resize-y rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Tags & Manual Flush */}
          <div className="space-y-2 border-t border-[var(--border-muted)] pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Tag className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              {tags.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-medium text-[var(--tone-sky)]"
                >
                  #{t}
                  <button
                    type="button"
                    onClick={() => {
                      setTags((prev) => prev.filter((item) => item !== t));
                      markDirty();
                    }}
                    aria-label={`Remove tag ${t}`}
                    className="hover:text-[var(--tone-rose)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-1 gap-2">
                <input
                  type="text"
                  aria-label="Add diary tag"
                  maxLength={40}
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="Add tag (e.g. build, gratitude)..."
                  className="min-w-[140px] flex-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddTag}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tag
                </button>
              </div>
              <button
                type="button"
                disabled={saveState === "saving"}
                onClick={() => commitDraft(selectedDate)}
                className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                Save Now
              </button>
            </div>
          </div>
        </section>

        {/* Right / Bottom Context Column: Completed Habits & Tasks on Selected Day */}
        <aside className="space-y-4 lg:col-span-2 xl:col-span-1">
          <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
              Day Activity · {formatShortDate(selectedDate)}
            </h3>

            {restDaysByDate[selectedDate] && (
              <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-[var(--hm-rest-border)] bg-[var(--hm-rest)] px-3 py-2 text-xs text-[var(--tone-sky)]">
                <MoonStar className="h-3.5 w-3.5 shrink-0" />
                <span>Rest Day: {restDaysByDate[selectedDate].reason}</span>
              </div>
            )}

            {/* Completed Habits */}
            <div className="mt-3 space-y-2">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Completed Habits ({daySnapshot.completedHabits.length})
              </p>
              {!habitLogsInScope ? (
                <div className="space-y-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-2.5 text-[11px] text-[var(--text-secondary)]">
                  <p>
                    Habit logs are currently loaded for {selectedYear - 1}–
                    {selectedYear}.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedYear(selectedDateYear)}
                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Load {selectedDateYear} habits
                  </button>
                </div>
              ) : daySnapshot.completedHabits.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  No completed habits logged on {selectedDate}.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {daySnapshot.completedHabits.map(({ habit, value, minSnap, stretched }) => (
                    <li
                      key={habit.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--tone-green)]" />
                        <span className="truncate font-medium">
                          {habit.title}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono-num text-[11px] text-[var(--text-secondary)]">
                        {habit.type === "boolean"
                          ? "Done"
                          : `${value}/${minSnap} ${habit.unit}`}
                        {stretched ? " ★" : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Completed Tasks */}
            <div className="mt-4 space-y-2 border-t border-[var(--border-muted)] pt-3">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Completed Tasks ({daySnapshot.completedTasks.length})
              </p>
              {daySnapshot.completedTasks.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">
                  No tasks completed on {selectedDate}.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {daySnapshot.completedTasks.map(({ task, projectName }) => (
                    <li
                      key={task.id}
                      className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--tone-green)]" />
                        <span className="truncate font-medium">
                          {task.title}
                        </span>
                      </div>
                      {projectName && (
                        <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-[var(--tone-sky)]">
                          <FolderGit2 className="h-2.5 w-2.5" />
                          {projectName}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Synced Google Calendar Events & Birthdays */}
            {calendarEvents.length > 0 && (
              <div className="mt-4 space-y-2 border-t border-[var(--border-muted)] pt-3">
                {(() => {
                  const dayCalEvents = getCalendarEventsForDate(
                    calendarEvents,
                    selectedDate
                  );
                  return (
                    <>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        Calendar, Birthdays &amp; Festivals ({dayCalEvents.length})
                      </p>
                      {dayCalEvents.length === 0 ? (
                        <p className="text-xs text-[var(--text-secondary)]">
                          No calendar events on {selectedDate}.
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {dayCalEvents.map((ev) => (
                            <li
                              key={ev.id}
                              className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-1.5">
                                  {ev.isBirthday ? (
                                    <Cake className="h-3.5 w-3.5 shrink-0 text-[var(--tone-amber)]" />
                                  ) : ev.isHoliday ? (
                                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--tone-green)]" />
                                  ) : (
                                    <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--tone-sky)]" />
                                  )}
                                  <span className="truncate font-medium">
                                    {ev.title}
                                  </span>
                                </div>
                                {ev.htmlLink && (
                                  <a
                                    href={ev.htmlLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`Open ${ev.title} in Google Calendar`}
                                    className="shrink-0 text-[var(--text-secondary)] hover:text-[var(--tone-sky)]"
                                  >
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                              <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                                {formatCalendarEventTimeRange(ev)} ·{" "}
                                {ev.calendarName}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
