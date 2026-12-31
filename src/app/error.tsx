"use client";

import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-canvas)] px-4">
      <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-[var(--bg-surface)] p-6 text-center shadow-xl">
        <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-rose-500" />
        <h1 className="text-lg font-bold">Something went wrong</h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          {error.message || "Unexpected application error."}
        </p>
        <button
          type="button"
          onClick={reset}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reload View
        </button>
      </div>
    </div>
  );
}
