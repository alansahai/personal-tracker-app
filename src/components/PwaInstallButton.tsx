"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
const promptSubscribers = new Set<() => void>();
let listenerAttached = false;

function notifySubscribers() {
  for (const cb of promptSubscribers) cb();
}

/**
 * Registers global `beforeinstallprompt` & `appinstalled` listeners once at app boot
 * so the install event isn't missed if the user lands on another tab before opening Profile.
 */
export function initPwaInstallListener(): void {
  if (typeof window === "undefined" || listenerAttached) return;
  listenerAttached = true;

  window.addEventListener("beforeinstallprompt", (e: Event) => {
    e.preventDefault();
    deferredInstallPrompt = e as BeforeInstallPromptEvent;
    notifySubscribers();
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    notifySubscribers();
  });
}

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const matchStandalone =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone = Boolean(
    (navigator as Navigator & { standalone?: boolean }).standalone
  );
  return matchStandalone || iosStandalone;
}

function detectIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function PwaInstallButton({ compact = false }: { compact?: boolean }) {
  const [hasPrompt, setHasPrompt] = useState<boolean>(
    () => deferredInstallPrompt !== null
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [isIos, setIsIos] = useState<boolean>(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    initPwaInstallListener();
    setIsInstalled(detectStandalone());
    setIsIos(detectIos());
    setHasPrompt(deferredInstallPrompt !== null);

    const onUpdate = () => {
      setIsInstalled(detectStandalone());
      setHasPrompt(deferredInstallPrompt !== null);
    };
    promptSubscribers.add(onUpdate);
    return () => {
      promptSubscribers.delete(onUpdate);
    };
  }, []);

  if (isInstalled) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-[var(--tone-green)]"
        title="Running as an installed app"
      >
        <CheckCircle2 className="h-3.5 w-3.5" />
        App Installed
      </span>
    );
  }

  const handleClick = async () => {
    if (deferredInstallPrompt) {
      setInstalling(true);
      try {
        await deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice.outcome === "accepted") {
          deferredInstallPrompt = null;
          setHasPrompt(false);
          setIsInstalled(true);
        }
      } finally {
        setInstalling(false);
      }
      return;
    }
    setShowInstructions((prev) => !prev);
  };

  return (
    <div className="relative inline-flex flex-col items-start">
      <button
        type="button"
        onClick={handleClick}
        disabled={installing}
        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border font-semibold transition ${
          hasPrompt
            ? "border-emerald-500/50 bg-emerald-600 text-white hover:bg-emerald-500"
            : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-emerald-500/40"
        } ${compact ? "px-3 py-1.5 text-xs" : "px-3.5 py-2 text-xs"} disabled:opacity-60`}
      >
        <Smartphone className="h-3.5 w-3.5" />
        <span>
          {installing ? "Opening prompt..." : "Install App"}
        </span>
      </button>

      {showInstructions && !hasPrompt && (
        <div
          role="status"
          className="mt-2 w-72 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 text-[11px] text-[var(--text-secondary)] shadow-lg"
        >
          <div className="flex items-start justify-between gap-2">
            <strong className="text-[var(--text-primary)]">
              Install on Mobile or Desktop
            </strong>
            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              aria-label="Close install instructions"
              className="rounded p-0.5 hover:bg-[var(--bg-surface)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {isIos ? (
            <p className="mt-1.5 leading-relaxed">
              In Safari, tap the <strong>Share</strong> icon (square with upward
              arrow), then choose <strong>Add to Home Screen</strong>.
            </p>
          ) : (
            <p className="mt-1.5 leading-relaxed">
              Open your browser menu (<strong>⋮</strong> on Chrome Android) and
              tap <strong>Install app</strong> or{" "}
              <strong>Add to Home screen</strong>.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
