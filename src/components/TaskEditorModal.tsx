"use client";

import React, { useEffect, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { toLocalDateKey } from "@/lib/dates";
import {
  PlannerTask,
  TaskPriority,
  TaskRecurrence,
  TaskSubtask,
} from "@/types/tracker";
import { ModalDialog } from "./ModalDialog";
import { Bell, Calendar, X } from "lucide-react";

export const PRIORITY_BADGE: Record<TaskPriority, string> = {
  high: "border-rose-500/40 bg-rose-500/10 text-[var(--tone-rose)]",
  medium: "border-amber-500/40 bg-amber-500/10 text-[var(--tone-amber)]",
  low: "border-sky-500/40 bg-sky-500/10 text-[var(--tone-sky)]",
};

export function formatReminderLeadLabel(minutes?: number | null): string {
  const m = minutes ?? 30;
  if (m === 0) return "At deadline";
  if (m >= 1440 && m % 1440 === 0) return `${m / 1440}d before`;
  if (m >= 60 && m % 60 === 0) return `${m / 60}h before`;
  return `${m}m before`;
}

export function TaskEditorModal({
  open,
  onClose,
  editingTask = null,
  defaultProjectId = null,
  defaultIsReminder = false,
}: {
  open: boolean;
  onClose: () => void;
  editingTask?: PlannerTask | null;
  defaultProjectId?: string | null;
  defaultIsReminder?: boolean;
}) {
  const { projects, googleCalendarStatus, addTask, updateTask } = useTracker();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("high");
  const [tag, setTag] = useState("Dev");
  const [deadlineDate, setDeadlineDate] = useState(() =>
    toLocalDateKey(new Date())
  );
  const [deadlineTime, setDeadlineTime] = useState("");
  const [projectId, setProjectId] = useState<string>("");
  const [isReminder, setIsReminder] = useState(false);
  const [reminderMinutesBefore, setReminderMinutesBefore] = useState(30);
  const [syncToGoogleCalendar, setSyncToGoogleCalendar] = useState(false);
  const [recurrence, setRecurrence] = useState<TaskRecurrence>("none");
  const [subtasks, setSubtasks] = useState<TaskSubtask[]>([]);
  const [newSubtask, setNewSubtask] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      const [dPart, tPart] = (editingTask.deadline || "").split("T");
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setPriority(editingTask.priority);
      setTag(editingTask.tag);
      setDeadlineDate(dPart || toLocalDateKey(new Date()));
      setDeadlineTime(tPart || "");
      setProjectId(editingTask.projectId || "");
      setIsReminder(Boolean(editingTask.isReminder));
      setReminderMinutesBefore(editingTask.reminderMinutesBefore ?? 30);
      setSyncToGoogleCalendar(
        Boolean(editingTask.syncToGoogleCalendar || editingTask.googleEventId)
      );
      setRecurrence(editingTask.recurrence || "none");
      setSubtasks(editingTask.subtasks || []);
    } else {
      const matchedProject = defaultProjectId
        ? projects.find((p) => p.id === defaultProjectId)
        : undefined;
      setTitle("");
      setDescription("");
      setPriority(defaultIsReminder ? "medium" : "high");
      setTag(matchedProject ? matchedProject.name.slice(0, 30) : "Dev");
      setDeadlineDate(toLocalDateKey(new Date()));
      setDeadlineTime(defaultIsReminder ? "09:00" : "");
      setProjectId(defaultProjectId || "");
      setIsReminder(defaultIsReminder);
      setReminderMinutesBefore(30);
      setSyncToGoogleCalendar(false);
      setRecurrence("none");
      setSubtasks([]);
    }
    setNewSubtask("");
  }, [open, editingTask, defaultProjectId, defaultIsReminder, projects]);

  const selectableProjects = projects.filter(
    (p) => !p.archived || p.id === projectId
  );

  const handleAddSubtask = () => {
    const trimmed = newSubtask.trim();
    if (!trimmed) return;
    setSubtasks((prev) => [
      ...prev,
      { id: `${Date.now()}-${prev.length}`, title: trimmed, done: false },
    ]);
    setNewSubtask("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const cleanDate = deadlineDate || toLocalDateKey(new Date());
      const cleanTime =
        deadlineTime && /^\d{2}:\d{2}$/.test(deadlineTime)
          ? deadlineTime
          : "";
      const combinedDeadline = cleanTime
        ? `${cleanDate}T${cleanTime}`
        : cleanDate;

      const payload = {
        title: title.trim(),
        description: description.trim(),
        priority,
        tag: tag.trim() || "Personal",
        deadline: combinedDeadline,
        projectId: projectId ? projectId : null,
        isReminder,
        reminderMinutesBefore: isReminder ? reminderMinutesBefore : null,
        syncToGoogleCalendar,
        googleEventId: editingTask?.googleEventId ?? null,
        googleCalendarId: editingTask?.googleCalendarId ?? null,
        recurrence,
        snoozedUntil: editingTask?.snoozedUntil ?? null,
        subtasks,
      };
      if (editingTask) {
        await updateTask(editingTask.id, payload);
      } else {
        await addTask(payload);
      }
      onClose();
    } catch {
      // Global error banner displays failure
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={
        editingTask
          ? "Edit Task / Reminder"
          : isReminder
          ? "New Reminder"
          : "New Priority Task"
      }
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label
            htmlFor="task-modal-title"
            className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
          >
            Title *
          </label>
          <input
            id="task-modal-title"
            type="text"
            required
            autoFocus
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              isReminder
                ? "e.g., Follow up on API audit"
                : "e.g., Deploy tracker update to Vercel"
            }
            className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
          />
        </div>

        <div>
          <label
            htmlFor="task-modal-desc"
            className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
          >
            Notes (optional)
          </label>
          <input
            id="task-modal-desc"
            type="text"
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Key deliverables or context"
            className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="task-modal-date"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Due Date
            </label>
            <input
              id="task-modal-date"
              type="date"
              required
              value={deadlineDate}
              onChange={(e) =>
                setDeadlineDate(e.target.value || toLocalDateKey(new Date()))
              }
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor="task-modal-time"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Time (optional)
            </label>
            <input
              id="task-modal-time"
              type="time"
              value={deadlineTime}
              onChange={(e) => setDeadlineTime(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor="task-modal-tag"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Tag
            </label>
            <input
              id="task-modal-tag"
              type="text"
              maxLength={50}
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="Dev / Work / Personal"
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="task-modal-project"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Link Project (optional)
            </label>
            <select
              id="task-modal-project"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm outline-none focus:border-emerald-500"
            >
              <option value="">Personal timeline only</option>
              {selectableProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.archived ? " (Archived)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="task-modal-recurrence"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Recurrence
            </label>
            <select
              id="task-modal-recurrence"
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as TaskRecurrence)}
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm outline-none focus:border-emerald-500"
            >
              <option value="none">One-time (no repeat)</option>
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays (Mon–Fri)</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>
        </div>

        {/* Reminder + Calendar Alarm */}
        <div className="space-y-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
          <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium">
            <span className="flex items-center gap-2 text-[var(--text-primary)]">
              <Bell className="h-3.5 w-3.5 shrink-0 text-[var(--tone-amber)]" />
              Mark as Reminder (in-app alert + .ics calendar alarm)
            </span>
            <input
              type="checkbox"
              checked={isReminder}
              onChange={(e) => setIsReminder(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-emerald-500"
            />
          </label>

          {isReminder && (
            <div className="flex flex-col gap-1.5 border-t border-[var(--border-muted)] pt-2.5 sm:flex-row sm:items-center sm:justify-between">
              <label
                htmlFor="task-modal-alarm"
                className="text-[11px] text-[var(--text-secondary)]"
              >
                Calendar alarm lead time (.ics VALARM)
              </label>
              <select
                id="task-modal-alarm"
                value={reminderMinutesBefore}
                onChange={(e) =>
                  setReminderMinutesBefore(Number(e.target.value))
                }
                className="min-h-[38px] w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)] sm:w-48"
              >
                <option value={0}>At start / due time</option>
                <option value={15}>15 minutes before</option>
                <option value={30}>30 minutes before</option>
                <option value={60}>1 hour before</option>
                <option value={1440}>1 day before</option>
              </select>
            </div>
          )}

          <div className="border-t border-[var(--border-muted)] pt-2.5">
            <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-medium">
              <span className="flex items-center gap-2 text-[var(--text-primary)]">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--tone-sky)]" />
                Sync directly to Google Calendar
              </span>
              <input
                type="checkbox"
                checked={syncToGoogleCalendar}
                onChange={(e) => setSyncToGoogleCalendar(e.target.checked)}
                className="h-5 w-5 shrink-0 accent-emerald-500"
              />
            </label>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
              {!googleCalendarStatus.connected
                ? "Connect Google Calendar in Settings to push planner deadlines directly."
                : googleCalendarStatus.canWrite === false
                ? "Reconnect Google Calendar once in Settings to grant write permission."
                : editingTask?.googleEventId
                ? "Linked to Google Calendar event — edits & completion update automatically."
                : "Pushes this task/reminder onto your Primary Google Calendar automatically."}
            </p>
          </div>
        </div>

        {/* Subtasks */}
        <div className="space-y-2">
          <span className="block text-xs font-medium text-[var(--text-secondary)]">
            Subtasks
          </span>
          <div className="flex gap-2">
            <input
              type="text"
              aria-label="New subtask"
              value={newSubtask}
              onChange={(e) => setNewSubtask(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddSubtask();
                }
              }}
              placeholder="Add a subtask step"
              className="min-h-[38px] flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={handleAddSubtask}
              className="min-h-[38px] rounded-xl border border-[var(--border-default)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
            >
              Add
            </button>
          </div>
          {subtasks.length > 0 && (
            <ul className="space-y-1.5">
              {subtasks.map((st) => (
                <li
                  key={st.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
                >
                  <span className="min-w-0 break-words">{st.title}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSubtasks((prev) =>
                        prev.filter((item) => item.id !== st.id)
                      )
                    }
                    aria-label={`Remove ${st.title}`}
                    className="flex min-h-[28px] min-w-[28px] shrink-0 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--tone-rose)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Priority
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(["high", "medium", "low"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriority(p)}
                className={`min-h-[38px] rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition ${
                  priority === p
                    ? PRIORITY_BADGE[p]
                    : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 sm:flex sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl border border-[var(--border-default)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[40px] rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
          >
            {saving ? "Saving..." : editingTask ? "Save Changes" : "Save"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
