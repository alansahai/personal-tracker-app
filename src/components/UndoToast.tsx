"use client";

import React from "react";
import { useTracker } from "@/context/TrackerContext";
import { RotateCcw, X } from "lucide-react";

export function UndoToast() {
  const { undoAction, runUndo, dismissUndo } = useTracker();

  if (!undoAction) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] left-4 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-4 py-3 text-xs shadow-2xl sm:bottom-6"
    >
      <span className="font-medium text-[var(--text-primary)]">
        {undoAction.label}
      </span>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => runUndo().catch(() => {})}
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
        >
          <RotateCcw className="h-3 w-3" />
          Undo
        </button>
        <button
          type="button"
          onClick={dismissUndo}
          aria-label="Dismiss notification"
          className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
