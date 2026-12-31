"use client";

import React, { useMemo, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { formatShortDate, getDeadlineStatus, toLocalDateKey } from "@/lib/dates";
import { PlannerTask, TaskPriority } from "@/types/tracker";
import { ModalDialog } from "./ModalDialog";
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  Edit3,
  Plus,
  Trash2,
} from "lucide-react";

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  high: "border-rose-500/40 bg-rose-500/10 text-rose-400",
  medium: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  low: "border-sky-500/40 bg-sky-500/10 text-sky-400",
};

export function TaskPlannerView() {
  const { tasks, addTask, updateTask, toggleTaskComplete, deleteTask } =
    useTracker();

  const [tab, setTab] = useState<"active" | "completed">("active");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<PlannerTask | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("high");
  const [tag, setTag] = useState("Dev");
  const [deadline, setDeadline] = useState(toLocalDateKey(new Date()));
  const [saving, setSaving] = useState(false);

  const filteredTasks = useMemo(() => {
    const list = tasks.filter((t) =>
      tab === "active" ? !t.completed : t.completed
    );
    return [...list].sort((a, b) => a.deadline.localeCompare(b.deadline));
  }, [tasks, tab]);

  const openNewTask = () => {
    setEditingTask(null);
    setTitle("");
    setDescription("");
    setPriority("high");
    setTag("Dev");
    setDeadline(toLocalDateKey(new Date()));
    setEditorOpen(true);
  };

  const openEditTask = (t: PlannerTask) => {
    setEditingTask(t);
    setTitle(t.title);
    setDescription(t.description);
    setPriority(t.priority);
    setTag(t.tag);
    setDeadline(t.deadline);
    setEditorOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        priority,
        tag: tag.trim() || "Personal",
        deadline,
      };
      if (editingTask) {
        await updateTask(editingTask.id, payload);
      } else {
        await addTask(payload);
      }
      setEditorOpen(false);
    } catch {
      // Global banner shows write failure; keep editor open
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div>
          <h1 className="text-lg font-bold tracking-tight">
            Personal Task &amp; Deadline Planner
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Track priority deadlines separately from your calendar with in-app
            alerts.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewTask}
          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
        >
          <Plus className="h-4 w-4" />
          New Deadline
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        {(
          [
            {
              id: "active",
              label: `Active (${tasks.filter((t) => !t.completed).length})`,
            },
            {
              id: "completed",
              label: `Completed (${tasks.filter((t) => t.completed).length})`,
            },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
              tab === item.id
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] ring-1 ring-[var(--border-default)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center">
          <p className="text-sm font-medium">
            {tab === "active"
              ? "No active deadlines right now."
              : "No completed tasks yet."}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {tab === "active"
              ? "Add a priority task with a deadline to get in-app reminders."
              : "Ship your active tasks to see them archived here."}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredTasks.map((task) => {
            const status = getDeadlineStatus(task.deadline);
            return (
              <div
                key={task.id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 transition hover:border-[var(--text-secondary)]/50"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <button
                    type="button"
                    onClick={() => toggleTaskComplete(task.id, !task.completed)}
                    aria-label={
                      task.completed ? "Mark incomplete" : "Mark complete"
                    }
                    className="mt-0.5 shrink-0 text-[var(--text-secondary)] hover:text-emerald-400"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={`text-sm font-semibold ${
                          task.completed
                            ? "line-through text-[var(--text-secondary)]"
                            : ""
                        }`}
                      >
                        {task.title}
                      </h3>
                      <span
                        className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${PRIORITY_BADGE[task.priority]}`}
                      >
                        {task.priority}
                      </span>
                      <span className="rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                        {task.tag}
                      </span>
                    </div>

                    {task.description && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {task.description}
                      </p>
                    )}

                    <div className="mt-2 flex items-center gap-2 text-xs">
                      <CalendarClock
                        className={`h-3.5 w-3.5 ${
                          task.completed
                            ? "text-[var(--text-secondary)]"
                            : status.urgency === "overdue"
                            ? "text-rose-400"
                            : status.urgency === "today"
                            ? "text-amber-400"
                            : status.urgency === "soon"
                            ? "text-sky-400"
                            : "text-[var(--text-secondary)]"
                        }`}
                      />
                      <span className="font-mono-num text-[var(--text-secondary)]">
                        {formatShortDate(task.deadline.split("T")[0])}
                      </span>
                      {!task.completed && (
                        <span
                          className={`font-medium ${
                            status.urgency === "overdue"
                              ? "text-rose-400"
                              : status.urgency === "today"
                              ? "text-amber-300"
                              : status.urgency === "soon"
                              ? "text-sky-400"
                              : "text-[var(--text-secondary)]"
                          }`}
                        >
                          · {status.label}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditTask(task)}
                    aria-label={`Edit ${task.title}`}
                    className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteTask(task.id)}
                    aria-label={`Delete ${task.title}`}
                    className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-rose-500/10 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Task Dialog */}
      <ModalDialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingTask ? "Edit Task Deadline" : "New Priority Task"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label
              htmlFor="task-title"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Task Title
            </label>
            <input
              id="task-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Deploy tracker app to Vercel"
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor="task-desc"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Notes (optional)
            </label>
            <input
              id="task-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Key deliverables or checklist"
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="task-deadline"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Deadline Date
              </label>
              <input
                id="task-deadline"
                type="date"
                required
                value={deadline}
                onChange={(e) =>
                  setDeadline(e.target.value || toLocalDateKey(new Date()))
                }
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="task-tag"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Tag
              </label>
              <input
                id="task-tag"
                type="text"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="Dev / Work / Personal"
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>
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
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition ${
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

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="rounded-xl border border-[var(--border-default)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {saving
                ? "Saving..."
                : editingTask
                ? "Save Changes"
                : "Add Task"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
