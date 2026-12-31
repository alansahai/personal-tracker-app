"use client";

import React, { useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { ALLOWED_EMAIL } from "@/lib/firebase";
import { Flame, ShieldCheck, Sparkles } from "lucide-react";

function formatAuthError(err: unknown): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code: unknown }).code)
      : "";
  switch (code) {
    case "auth/popup-blocked":
      return "Popup was blocked by your browser. Redirecting to Google Sign-In...";
    case "auth/popup-closed-by-user":
      return "Google sign-in popup was closed before completing.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized in Firebase Authentication → Settings → Authorized domains.";
    case "auth/operation-not-allowed":
      return "Google Sign-In is not enabled in Firebase Console → Authentication → Sign-in method.";
    default:
      return err instanceof Error
        ? err.message.replace("Firebase: ", "")
        : "Authentication failed.";
  }
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, authLoading, authError, signInWithGoogle } = useTracker();

  const [error, setError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  if (authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-canvas)]">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="grid grid-cols-3 gap-1">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <span
                key={i}
                className="h-3 w-3 animate-pulse rounded-[3px] bg-emerald-500/70"
                style={{ animationDelay: `${i * 75}ms` }}
              />
            ))}
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Loading Alan&apos;s Tracker...
          </p>
        </div>
      </div>
    );
  }

  if (user) {
    return <>{children}</>;
  }

  const displayError = error || authError;

  const handleGoogle = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setError(formatAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-7 shadow-xl">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
            <Flame className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">
              Alan S · Personal Tracker
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              GitHub-style multi-year habit &amp; deadline portfolio
            </p>
          </div>
        </div>

        <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
          <span>
            Google-only private workspace locked to verified{" "}
            <strong className="font-mono-num">{ALLOWED_EMAIL}</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={googleLoading}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
        >
          <Sparkles className="h-4 w-4" />
          {googleLoading ? "Connecting to Google..." : "Continue with Google"}
        </button>

        {displayError && (
          <div className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500 dark:text-rose-400">
            {displayError}
          </div>
        )}
      </div>
    </div>
  );
}
