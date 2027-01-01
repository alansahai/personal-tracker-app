"use client";

import React, { useEffect, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { JournalMood } from "@/types/tracker";
import { BookOpen, Check, Trash2 } from "lucide-react";

export const MOOD_OPTIONS: {
  id: JournalMood;
  label: string;
  emoji: string;
}[] = [
  { id: "great", label: "Great", emoji: "🔥" },
  { id: "good", label: "Good", emoji: "🙂" },
  { id: "neutral", label: "Okay", emoji: "😐" },
  { id: "low", label: "Low", emoji: "😔" },
  { id: "tough", label: "Tough", emoji: "🧱" },
];

export function DailyJournalEditor({
  dateKey,
  compact = false,
}: {
  dateKey: string;
  compact?: boolean;
}) {
  const { dayNotes, saveDayNote } = useTracker();
  const existing = dayNotes[dateKey];

  const [mood, setMood] = useState<JournalMood | null>(existing?.mood ?? null);
  const [note, setNote] = useState<string>(existing?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    setMood(existing?.mood ?? null);
    setNote(existing?.note ?? "");
    setSavedFlag(false);
  }, [dateKey, existing?.mood, existing?.note]);

  const dirty =
    mood !== (existing?.mood ?? null) ||
    note.trim() !== (existing?.note ?? "").trim();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedFlag(false);
    try {
      await saveDayNote(dateKey, note.trim(), mood);
      setSavedFlag(true);
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    setSavedFlag(false);
    try {
      setMood(null);
      setNote("");
      await saveDayNote(dateKey, "", null, { clearAll: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className={`space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] ${
        compact ? "p-3.5" : "p-3.5"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <BookOpen className="h-4 w-4 text-[var(--tone-sky)]" />
          <h3 className="text-xs font-semibold text-[var(--text-primary)]">
            Daily Journal · {dateKey}
          </h3>
        </div>
        {existing && (
          <button
            type="button"
            disabled={saving}
            onClick={handleClear}
            aria-label={`Clear journal entry for ${dateKey}`}
            className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--tone-rose)]"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        )}
      </div>

      {/* Optional mood */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Optional mood">
        <span className="mr-1 text-[11px] text-[var(--text-secondary)]">
          Mood (optional):
        </span>
        {MOOD_OPTIONS.map((opt) => {
          const active = mood === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMood(active ? null : opt.id)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                active
                  ? "border-sky-500/50 bg-sky-500/15 text-[var(--tone-sky)]"
                  : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span aria-hidden="true">{opt.emoji}</span>
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      <div>
        <label htmlFor={`journal-note-${dateKey}`} className="sr-only">
          Journal note for {dateKey}
        </label>
        <textarea
          id={`journal-note-${dateKey}`}
          rows={compact ? 2 : 3}
          maxLength={25000}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setSavedFlag(false);
          }}
          placeholder="Quick reflection, win, or context for this day..."
          className="w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-emerald-500 focus:outline-none"
        />
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-[var(--text-secondary)]">
          {savedFlag ? (
            <span className="inline-flex items-center gap-1 text-[var(--tone-green)]">
              <Check className="h-3.5 w-3.5" />
              Journal saved
            </span>
          ) : (
            `${note.length}/25000 chars`
          )}
        </span>
        <button
          type="submit"
          disabled={saving || (!dirty && Boolean(existing))}
          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
        >
          {saving ? "Saving..." : existing ? "Update Note" : "Save Note"}
        </button>
      </div>
    </form>
  );
}
