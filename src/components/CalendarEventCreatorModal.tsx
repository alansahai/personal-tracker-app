"use client";

import React, { useEffect, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { toLocalDateKey } from "@/lib/dates";
import { ModalDialog } from "./ModalDialog";
import { AlertCircle, Bell, Cake, Calendar, MapPin } from "lucide-react";

interface CalendarEventCreatorModalProps {
  open: boolean;
  onClose: () => void;
  defaultKind?: "event" | "birthday";
  onOpenSettings?: () => void;
}

/**
 * Creates a Google Calendar Event or annual recurring Birthday directly from
 * the app (`POST /api/gcal/events`), persisting immediately to Google Calendar
 * and mirroring into local `calendarEvents`.
 */
export function CalendarEventCreatorModal({
  open,
  onClose,
  defaultKind = "event",
  onOpenSettings,
}: CalendarEventCreatorModalProps) {
  const { googleCalendarStatus, createGoogleCalendarEvent } = useTracker();

  const [kind, setKind] = useState<"event" | "birthday">(defaultKind);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => toLocalDateKey(new Date()));
  const [allDay, setAllDay] = useState(false);
  const [startTime, setStartTime] = useState("19:00");
  const [endTime, setEndTime] = useState("20:00");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [reminderMinutesBefore, setReminderMinutesBefore] = useState<string>("30");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKind(defaultKind);
    setTitle("");
    setDate(toLocalDateKey(new Date()));
    setAllDay(defaultKind === "birthday");
    setStartTime("19:00");
    setEndTime("20:00");
    setLocation("");
    setDescription("");
    setReminderMinutesBefore(defaultKind === "birthday" ? "1440" : "30");
    setError(null);
  }, [open, defaultKind]);

  const handleKindSwitch = (next: "event" | "birthday") => {
    setKind(next);
    if (next === "birthday") {
      setAllDay(true);
      setReminderMinutesBefore("1440");
    } else {
      setAllDay(false);
      setReminderMinutesBefore("30");
    }
  };

  const canPushToGoogle =
    googleCalendarStatus.connected && googleCalendarStatus.canWrite !== false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const parsedReminder =
        reminderMinutesBefore === "none"
          ? null
          : Math.max(0, Number(reminderMinutesBefore) || 0);
      await createGoogleCalendarEvent({
        kind,
        title: title.trim(),
        date: date || toLocalDateKey(new Date()),
        allDay: kind === "birthday" ? true : allDay,
        startTime: kind === "event" && !allDay ? startTime : null,
        endTime: kind === "event" && !allDay ? endTime : null,
        location: location.trim(),
        description: description.trim(),
        reminderMinutesBefore: parsedReminder,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not add event to Google Calendar."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Add Event / Birthday to Google Calendar"
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!googleCalendarStatus.connected ? (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-[var(--tone-amber)]">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Connect your Google Calendar in Settings first so events &amp;
                birthdays push live to Google Calendar.
              </p>
            </div>
            {onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="shrink-0 rounded-lg border border-amber-500/40 bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold"
              >
                Open Settings
              </button>
            )}
          </div>
        ) : googleCalendarStatus.canWrite === false ? (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-[var(--tone-amber)]">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Your Google Calendar connection is still read-only. Reconnect
                once in Settings to grant event write permission.
              </p>
            </div>
            {onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="shrink-0 rounded-lg border border-amber-500/40 bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold"
              >
                Settings
              </button>
            )}
          </div>
        ) : null}

        {/* Event vs Birthday Mode */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleKindSwitch("event")}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              kind === "event"
                ? "border-sky-500 bg-sky-500/15 text-[var(--tone-sky)]"
                : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            Calendar Event
          </button>
          <button
            type="button"
            onClick={() => handleKindSwitch("birthday")}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              kind === "birthday"
                ? "border-amber-500 bg-amber-500/15 text-[var(--tone-amber)]"
                : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
            }`}
          >
            <Cake className="h-3.5 w-3.5" />
            Birthday (Annual)
          </button>
        </div>

        <div>
          <label
            htmlFor="gcal-create-title"
            className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
          >
            {kind === "birthday" ? "Person's Name *" : "Event Title *"}
          </label>
          <input
            id="gcal-create-title"
            type="text"
            required
            autoFocus
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              kind === "birthday"
                ? "e.g., David (will save as David's Birthday)"
                : "e.g., Movie with Friends / Team Meetup"
            }
            className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
          />
          {kind === "birthday" && (
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              Saves as an annual recurring Birthday event on your Primary Google
              Calendar and shows a Cake badge every year in the app.
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="gcal-create-date"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Date *
            </label>
            <input
              id="gcal-create-date"
              type="date"
              required
              value={date}
              onChange={(e) =>
                setDate(e.target.value || toLocalDateKey(new Date()))
              }
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor="gcal-create-reminder"
              className="mb-1.5 flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)]"
            >
              <Bell className="h-3.5 w-3.5 text-[var(--tone-amber)]" />
              Google Calendar Reminder
            </label>
            <select
              id="gcal-create-reminder"
              value={reminderMinutesBefore}
              onChange={(e) => setReminderMinutesBefore(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs outline-none focus:border-emerald-500"
            >
              <option value="none">Default calendar setting</option>
              <option value="0">At event time</option>
              <option value="15">15 minutes before</option>
              <option value="30">30 minutes before</option>
              <option value="60">1 hour before</option>
              <option value="120">2 hours before</option>
              <option value="1440">1 day before</option>
            </select>
          </div>
        </div>

        {kind === "event" && (
          <>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={allDay}
                onChange={(e) => setAllDay(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-600"
              />
              <span>All-day event</span>
            </label>

            {!allDay && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="gcal-create-start"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Start Time
                  </label>
                  <input
                    id="gcal-create-start"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="gcal-create-end"
                    className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    End Time
                  </label>
                  <input
                    id="gcal-create-end"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="gcal-create-location"
                className="mb-1.5 flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)]"
              >
                <MapPin className="h-3.5 w-3.5" />
                Location (optional)
              </label>
              <input
                id="gcal-create-location"
                type="text"
                maxLength={300}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., PVR Cinemas / Church Hall"
                className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          </>
        )}

        <div>
          <label
            htmlFor="gcal-create-desc"
            className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
          >
            Notes (optional)
          </label>
          <input
            id="gcal-create-desc"
            type="text"
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Details, seat number, gift ideas..."
            className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
          />
        </div>

        {error && (
          <p className="text-xs text-[var(--tone-rose)]">{error}</p>
        )}

        <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl border border-[var(--border-default)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !canPushToGoogle}
            className="min-h-[40px] rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {saving
              ? "Adding..."
              : kind === "birthday"
              ? "Add Birthday to GCal"
              : "Add Event to GCal"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
