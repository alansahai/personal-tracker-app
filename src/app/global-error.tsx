"use client";

import React from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-dvh items-center justify-center bg-slate-950 p-4 text-slate-100">
        <div className="max-w-md rounded-2xl border border-rose-500/40 bg-slate-900 p-6 text-center">
          <h1 className="text-lg font-bold">Application Error</h1>
          <p className="mt-2 text-xs text-slate-400">
            {error.message || "Critical error occurred."}
          </p>
          <button
            type="button"
            onClick={reset}
            className="mt-4 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Recover
          </button>
        </div>
      </body>
    </html>
  );
}
