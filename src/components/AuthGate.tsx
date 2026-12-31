"use client";

import React, { useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { ALLOWED_EMAIL } from "@/lib/firebase";
import { Flame, Lock, Mail, ShieldCheck, Sparkles } from "lucide-react";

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
      return "This sign-in method is not enabled in Firebase Console → Authentication → Sign-in method.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password. If this is your first time using email login, click 'Set password' below.";
    case "auth/email-already-in-use":
      return "An account already exists for this email. Switch to 'Sign in' instead.";
    default:
      return err instanceof Error
        ? err.message.replace("Firebase: ", "")
        : "Authentication failed.";
  }
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const {
    user,
    authLoading,
    authError,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
  } = useTracker();

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState(ALLOWED_EMAIL);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);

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
            Loading Alan&apos;s 2027 Tracker...
          </p>
        </div>
      </div>
    );
  }

  if (user) {
    return <>{children}</>;
  }

  const displayError = error || authError;
  const isBusy = googleLoading || emailLoading;

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setEmailLoading(true);
    try {
      if (mode === "signin") {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(email, password);
      }
    } catch (err: unknown) {
      setError(formatAuthError(err));
    } finally {
      setEmailLoading(false);
    }
  };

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
              Alan S · 2027 Tracker
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              GitHub-style 365-day habit &amp; deadline portfolio
            </p>
          </div>
        </div>

        <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            Private workspace locked to{" "}
            <strong className="font-mono-num">{ALLOWED_EMAIL}</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={isBusy}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] px-4 py-2.5 text-sm font-medium transition hover:border-emerald-500/50 hover:bg-[var(--bg-canvas)] disabled:opacity-60"
        >
          <Sparkles className="h-4 w-4 text-emerald-400" />
          {googleLoading ? "Connecting to Google..." : "Continue with Google"}
        </button>

        <div className="my-5 flex items-center gap-3 text-xs text-[var(--text-secondary)]">
          <span className="h-px flex-1 bg-[var(--border-default)]" />
          <span>or with email</span>
          <span className="h-px flex-1 bg-[var(--border-default)]" />
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="auth-email"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Authorized Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={ALLOWED_EMAIL}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] py-2.5 pr-3 pl-9 text-sm outline-none transition focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                autoComplete={
                  mode === "signin" ? "current-password" : "new-password"
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] py-2.5 pr-3 pl-9 text-sm outline-none transition focus:border-emerald-500"
              />
            </div>
          </div>

          {displayError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
              {displayError}
            </div>
          )}

          <button
            type="submit"
            disabled={isBusy}
            className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
          >
            {emailLoading
              ? "Signing in..."
              : mode === "signin"
              ? "Sign In"
              : "Create Owner Account"}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-[var(--text-secondary)]">
          {mode === "signin"
            ? "First time setting up password?"
            : "Already registered?"}{" "}
          <button
            type="button"
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setError(null);
            }}
            className="font-medium text-emerald-400 hover:underline"
          >
            {mode === "signin" ? "Set password" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
}
