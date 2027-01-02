"use client";

import React, { useEffect, useMemo, useState } from "react";
import { HeatmapThemeId, MeetingNote } from "@/types/tracker";
import {
  exportMeetingImageBlob,
  exportMeetingPdfBlob,
  MeetingExportOptions,
  sanitizeFilenamePart,
} from "@/lib/meetingExport";
import { formatMeetingAsMarkdown, formatMeetingTimeRange } from "@/lib/meetings";
import { ModalDialog } from "./ModalDialog";
import {
  Check,
  Copy,
  FileDown,
  Image as ImageIcon,
  Printer,
  Share2,
} from "lucide-react";

interface MeetingExportModalProps {
  open: boolean;
  meeting: MeetingNote | null;
  categoryName: string;
  ownerDisplayName: string;
  ownerHandle: string;
  accentTheme: HeatmapThemeId;
  onClose: () => void;
}

function triggerBlobDownload(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Live App-UI preview & group share modal for Meeting Notes (MoM).
 * Generates exact App-UI PNG images, direct multi-page App-UI PDF files
 * (Option A, zero dependencies), printable sheets, and Markdown copy.
 */
export function MeetingExportModal({
  open,
  meeting,
  categoryName,
  ownerDisplayName,
  ownerHandle,
  accentTheme,
  onClose,
}: MeetingExportModalProps) {
  const [themeMode, setThemeMode] = useState<"dark" | "light">("dark");
  const [headerBadgeText, setHeaderBadgeText] = useState("");
  const [showAttendees, setShowAttendees] = useState(true);
  const [showAgenda, setShowAgenda] = useState(true);
  const [showMinutes, setShowMinutes] = useState(true);
  const [showTags, setShowTags] = useState(true);
  const [showFooter, setShowFooter] = useState(true);

  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [rendering, setRendering] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);

  // Match active DOM dark/light theme when modal opens
  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const isLight =
      document.documentElement.getAttribute("data-theme") === "light";
    setThemeMode(isLight ? "light" : "dark");
    setHeaderBadgeText(
      meeting?.groupName
        ? `${meeting.groupName} · Minutes`
        : `${ownerDisplayName} · Tracker`
    );
    setStatusMsg(null);
  }, [open, meeting?.id, meeting?.groupName, ownerDisplayName]);

  const exportOpts = useMemo<MeetingExportOptions>(
    () => ({
      themeMode,
      accentTheme,
      categoryName,
      ownerDisplayName,
      ownerHandle,
      headerBadgeText:
        headerBadgeText.trim() || `${ownerDisplayName} · Tracker`,
      showAttendees,
      showAgenda,
      showMinutes,
      showTags,
      showFooter,
    }),
    [
      themeMode,
      accentTheme,
      categoryName,
      ownerDisplayName,
      ownerHandle,
      headerBadgeText,
      showAttendees,
      showAgenda,
      showMinutes,
      showTags,
      showFooter,
    ]
  );

  useEffect(() => {
    if (!open || !meeting) return;
    let active = true;
    setRendering(true);
    exportMeetingImageBlob(meeting, exportOpts)
      .then((res) => {
        if (!active) return;
        setPreviewUrl(res.previewUrl);
        setImageBlob(res.blob);
      })
      .catch(() => {
        if (active) setStatusMsg("Could not render image preview.");
      })
      .finally(() => {
        if (active) setRendering(false);
      });
    return () => {
      active = false;
    };
  }, [open, meeting, exportOpts]);

  if (!meeting) return null;

  const baseFile = `mom-${meeting.date}-${sanitizeFilenamePart(meeting.title)}`;

  const handleDownloadPng = async () => {
    setStatusMsg(null);
    const blob =
      imageBlob || (await exportMeetingImageBlob(meeting, exportOpts)).blob;
    triggerBlobDownload(`${baseFile}.png`, blob);
    setStatusMsg("Saved App-UI Image (.png)");
  };

  const handleDownloadPdf = () => {
    setStatusMsg(null);
    const { blob, pageCount } = exportMeetingPdfBlob(meeting, exportOpts);
    triggerBlobDownload(`${baseFile}.pdf`, blob);
    setStatusMsg(`Saved App-UI PDF (${pageCount} page${pageCount > 1 ? "s" : ""})`);
  };

  const handleNativeShare = async () => {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
      return;
    }
    try {
      const blob =
        imageBlob || (await exportMeetingImageBlob(meeting, exportOpts)).blob;
      const file = new File([blob], `${baseFile}.png`, { type: "image/png" });
      if (navigator.canShare && !navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: meeting.title,
          text: formatMeetingAsMarkdown(meeting, categoryName, ownerDisplayName),
        });
        return;
      }
      await navigator.share({
        title: `${meeting.title} · Minutes`,
        files: [file],
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleCopyText = async () => {
    const md = formatMeetingAsMarkdown(meeting, categoryName, ownerDisplayName);
    await navigator.clipboard.writeText(md);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 1800);
  };

  const canShareFiles =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Export / Share Meeting Notes"
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Customization Controls */}
        <div className="space-y-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Card UI Theme:
              </span>
              <button
                type="button"
                onClick={() => setThemeMode("dark")}
                className={`min-h-[30px] rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  themeMode === "dark"
                    ? "border-emerald-500/60 bg-emerald-500/15 text-[var(--tone-green)]"
                    : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                App Dark
              </button>
              <button
                type="button"
                onClick={() => setThemeMode("light")}
                className={`min-h-[30px] rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  themeMode === "light"
                    ? "border-emerald-500/60 bg-emerald-500/15 text-[var(--tone-green)]"
                    : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                Clean Light
              </button>
            </div>

            <div className="min-w-0 sm:w-64">
              <input
                type="text"
                aria-label="Export card header text"
                maxLength={80}
                value={headerBadgeText}
                onChange={(e) => setHeaderBadgeText(e.target.value)}
                placeholder="Organization / Header label"
                className="min-h-[32px] w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-[var(--border-muted)] pt-2.5 text-xs">
            {[
              {
                label: "Attendees",
                checked: showAttendees,
                set: setShowAttendees,
              },
              { label: "Agenda", checked: showAgenda, set: setShowAgenda },
              {
                label: "Full Minutes",
                checked: showMinutes,
                set: setShowMinutes,
              },
              { label: "Tags", checked: showTags, set: setShowTags },
              {
                label: "Prepared-by Footer",
                checked: showFooter,
                set: setShowFooter,
              },
            ].map((toggle) => (
              <label
                key={toggle.label}
                className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-secondary)]"
              >
                <input
                  type="checkbox"
                  checked={toggle.checked}
                  onChange={(e) => toggle.set(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-emerald-600"
                />
                <span>{toggle.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Live Exact App-UI Card Preview */}
        <div className="max-h-[46vh] overflow-y-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-2">
          {rendering && !previewUrl ? (
            <p className="py-10 text-center text-xs text-[var(--text-secondary)]">
              Rendering App-UI preview...
            </p>
          ) : previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={`Preview of ${meeting.title} meeting minutes`}
              className="mx-auto block h-auto w-full rounded-lg"
            />
          ) : null}
        </div>

        {statusMsg && (
          <p className="text-xs font-medium text-[var(--tone-green)]">
            {statusMsg}
          </p>
        )}

        {/* Primary Export Actions */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
          <div className="col-span-2 grid grid-cols-2 gap-2 sm:flex sm:items-center">
            <button
              type="button"
              onClick={() => void handleDownloadPng()}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <ImageIcon className="h-4 w-4" />
              Image (.png)
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-[var(--tone-green)] hover:bg-emerald-500/25"
            >
              <FileDown className="h-4 w-4" />
              PDF (.pdf)
            </button>
          </div>

          <div className="col-span-2 flex flex-wrap items-center justify-end gap-2">
            {canShareFiles && (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:border-[var(--tone-sky)]"
              >
                <Share2 className="h-3.5 w-3.5 text-[var(--tone-sky)]" />
                Share
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:border-[var(--tone-green)]"
            >
              {copiedText ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--tone-green)]" />
                  Copied Text
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Text
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:text-[var(--text-primary)]"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
          </div>
        </div>
      </div>

      {/* Print-only Vector Sheet (@media print displays this cleanly) */}
      <div
        id="meeting-print-sheet"
        className="hidden print:block"
        data-print-theme={themeMode}
      >
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 text-[var(--text-primary)]">
          <div className="mb-4 flex items-start justify-between gap-4 border-b border-[var(--border-default)] pb-4">
            <div>
              <p className="font-mono-num text-xs text-[var(--tone-green)]">
                {exportOpts.headerBadgeText}
              </p>
              <h1 className="mt-1 text-2xl font-bold">{meeting.title}</h1>
              <p className="mt-1 font-mono-num text-xs text-[var(--text-secondary)]">
                {meeting.date}
                {formatMeetingTimeRange(meeting.startTime, meeting.endTime)
                  ? ` · ${formatMeetingTimeRange(meeting.startTime, meeting.endTime)}`
                  : ""}
                {meeting.location ? ` · ${meeting.location}` : ""}
              </p>
            </div>
            <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-[var(--tone-green)]">
              {categoryName}
              {meeting.groupName ? ` · ${meeting.groupName}` : ""}
            </span>
          </div>

          {showAttendees && meeting.attendees.length > 0 && (
            <div className="mb-4">
              <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[var(--tone-green)]">
                Attendees
              </p>
              <p className="text-sm">{meeting.attendees.join(", ")}</p>
            </div>
          )}

          {showAgenda && meeting.agenda.trim() && (
            <div className="mb-4">
              <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[var(--tone-green)]">
                Agenda
              </p>
              <p className="whitespace-pre-wrap text-sm">{meeting.agenda}</p>
            </div>
          )}

          {showMinutes && meeting.minutes.trim() && (
            <div className="mb-4">
              <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[var(--tone-green)]">
                Discussion & Minutes
              </p>
              <p className="whitespace-pre-wrap text-sm leading-relaxed">
                {meeting.minutes}
              </p>
            </div>
          )}

          {meeting.decisions.length > 0 && (
            <div className="mb-4">
              <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[var(--tone-green)]">
                Key Decisions
              </p>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {meeting.decisions.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </div>
          )}

          {meeting.actionItems.length > 0 && (
            <div className="mb-4">
              <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[var(--tone-green)]">
                Action Items
              </p>
              <ul className="space-y-1 text-sm">
                {meeting.actionItems.map((item) => (
                  <li key={item.id}>
                    {item.completed ? "[x]" : "[ ]"} {item.text}
                    {item.assignee ? ` — ${item.assignee}` : ""}
                    {item.dueDate ? ` (Due ${item.dueDate})` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {showFooter && (
            <p className="mt-6 border-t border-[var(--border-muted)] pt-3 font-mono-num text-xs text-[var(--text-secondary)]">
              Prepared by {ownerDisplayName} ({ownerHandle}) · {meeting.date}
            </p>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
