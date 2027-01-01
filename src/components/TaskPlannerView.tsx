"use client";

import React, { useMemo, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import {
  addCalendarDays,
  formatShortDate,
  getDeadlineStatus,
  toLocalDateKey,
} from "@/lib/dates";
import {
  PlannerTask,
  TaskPriority,
  TaskRecurrence,
  TaskSubtask,
} from "@/types/tracker";
import { ModalDialog } from "./ModalDialog";
import { PageBanner } from "./PageBanner";
import { startFocusSession } from "./FocusTimerBanner";
import { generateTasksIcs } from "@/lib/ics";
import { triggerFileDownload } from "@/lib/download";
import {
  AlarmClock,
  CalendarClock,
  CheckCircle2,
  Circle,
  Download,
  Edit3,
  ListTodo,
  Plus,
  Repeat,
  Timer,
  Trash2,
  X,
} from "lucide-react";

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  high: "border-rose-500/40 bg-rose-500/10 text-[var(--tone-rose)]",
  medium: "border-amber-500/40 bg-amber-500/10 text-[var(--tone-amber)]",
  low: "border-sky-500/40 bg-sky-500/10 text-[var(--tone-sky)]",
};

export function TaskPlannerView() {
  const {
    tasks,
    addTask,
    updateTask,
    toggleTaskComplete,
    snoozeTask,
    toggleSubtask,
    deleteTask,
  } = useTracker();

  const [tab, setTab] = useState<"active" | "completed">("active");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<PlannerTask | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("high");
  const [tag, setTag] = useState("Dev");
  const [deadline, setDeadline] = useState(toLocalDateKey(new Date()));
  const [recurrence, setRecurrence] = useState<TaskRecurrence>("none");
  const [subtasks, setSubtasks] = useState<TaskSubtask[]>([]);
  const [newSubtask, setNewSubtask] = useState("");
  const [saving, setSaving] = useState(false);

  const todayKey = toLocalDateKey(new Date());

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
    setRecurrence("none");
    setSubtasks([]);
    setNewSubtask("");
    setEditorOpen(true);
  };

  const openEditTask = (t: PlannerTask) => {
    setEditingTask(t);
    setTitle(t.title);
    setDescription(t.description);
    setPriority(t.priority);
    setTag(t.tag);
    setDeadline(t.deadline);
    setRecurrence(t.recurrence || "none");
    setSubtasks(t.subtasks || []);
    setNewSubtask("");
    setEditorOpen(true);
  };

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
      const payload = {
        title: title.trim(),
        description: description.trim(),
        priority,
        tag: tag.trim() || "Personal",
        deadline,
        recurrence,
        snoozedUntil: editingTask?.snoozedUntil ?? null,
        subtasks,
      };
      if (editingTask) {
        await updateTask(editingTask.id, payload);
      } else {
        await addTask(payload);
      }
      setEditorOpen(false);
    } catch {
      // Global banner displays failure
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageBanner
        title="Personal Task & Deadline Planner"
        subtitle="Track priority deadlines, subtasks, recurring tasks, and snoozed reminders separately from your calendar."
        icon={
          <ListTodo className="h-4 w-4 shrink-0 text-[var(--tone-sky)]" />
        }
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
            <button
              type="button"
              disabled={tasks.filter((t) => !t.completed).length === 0}
              onClick={() => {
                const ics = generateTasksIcs(tasks, { includeCompleted: false });
                triggerFileDownload(
                  `alan-deadlines-${todayKey}.ics`,
                  ics,
                  "text/calendar;charset=utf-8"
                );
              }}
              title="Download active deadlines as an iCalendar (.ics) file"
              className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-emerald-500/40 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 text-[var(--tone-sky)]" />
              Export .ics
            </button>

            <button
              type="button"
              onClick={openNewTask}
              className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
            >
              <Plus className="h-4 w-4" />
              New Deadline
            </button>
          </div>
        }
      />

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
            className={`min-h-[36px] rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
              tab === item.id
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] ring-1 ring-[var(--border-default)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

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
            const isSnoozed = Boolean(
              task.snoozedUntil && task.snoozedUntil > todayKey
            );
            const taskSubtasks = task.subtasks || [];
            const doneSubtasks = taskSubtasks.filter((s) => s.done).length;

            return (
              <div
                key={task.id}
                className="flex flex-col gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 transition hover:border-[var(--text-secondary)]/50 sm:flex-row sm:items-start sm:justify-between sm:p-5"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      toggleTaskComplete(task.id, !task.completed).catch(
                        () => {}
                      )
                    }
                    aria-label={
                      task.completed ? "Mark incomplete" : "Mark complete"
                    }
                    className="mt-0.5 flex min-h-[28px] min-w-[28px] shrink-0 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--tone-green)]"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="h-5 w-5 text-[var(--tone-green)]" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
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
                      {task.recurrence && task.recurrence !== "none" && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] text-[var(--tone-sky)]">
                          <Repeat className="h-2.5 w-2.5" />
                          {task.recurrence}
                        </span>
                      )}
                      {isSnoozed && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-[10px] text-[var(--tone-amber)]">
                          <AlarmClock className="h-2.5 w-2.5" />
                          Snoozed → {task.snoozedUntil}
                        </span>
                      )}
                    </div>

                    {task.description && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {task.description}
                      </p>
                    )}

                    {/* Subtasks checklist */}
                    {taskSubtasks.length > 0 && (
                      <div className="mt-2.5 space-y-1.5 border-l-2 border-[var(--border-default)] pl-3">
                        <p className="font-mono-num text-[10px] text-[var(--text-secondary)]">
                          Subtasks {doneSubtasks}/{taskSubtasks.length}
                        </p>
                        {taskSubtasks.map((st) => (
                          <label
                            key={st.id}
                            className="flex cursor-pointer items-center gap-2 text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={st.done}
                              onChange={() =>
                                toggleSubtask(task.id, st.id).catch(() => {})
                              }
                              className="h-4 w-4 rounded accent-emerald-500"
                            />
                            <span
                              className={
                                st.done
                                  ? "line-through text-[var(--text-secondary)]"
                                  : ""
                              }
                            >
                              {st.title}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarClock
                          className={`h-3.5 w-3.5 ${
                            task.completed
                              ? "text-[var(--text-secondary)]"
                              : status.urgency === "overdue"
                              ? "text-[var(--tone-rose)]"
                              : status.urgency === "today"
                              ? "text-[var(--tone-amber)]"
                              : status.urgency === "soon"
                              ? "text-[var(--tone-sky)]"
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
                                ? "text-[var(--tone-rose)]"
                                : status.urgency === "today"
                                ? "text-[var(--tone-amber)]"
                                : status.urgency === "soon"
                                ? "text-[var(--tone-sky)]"
                                : "text-[var(--text-secondary)]"
                            }`}
                          >
                            · {status.label}
                          </span>
                        )}
                      </span>

                      {!task.completed && (
                        <span className="flex items-center gap-1">
                          {isSnoozed ? (
                            <button
                              type="button"
                              onClick={() =>
                                snoozeTask(task.id, null).catch(() => {})
                              }
                              className="min-h-[28px] rounded-md border border-[var(--border-default)] px-2 py-0.5 text-[11px] hover:border-[var(--tone-sky)]"
                            >
                              Unsnooze
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  snoozeTask(
                                    task.id,
                                    addCalendarDays(todayKey, 1)
                                  ).catch(() => {})
                                }
                                className="min-h-[28px] rounded-md border border-[var(--border-default)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                Snooze +1d
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  snoozeTask(
                                    task.id,
                                    addCalendarDays(todayKey, 3)
                                  ).catch(() => {})
                                }
                                className="min-h-[28px] rounded-md border border-[var(--border-default)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                +3d
                              </button>
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-end gap-1.5 border-t border-[var(--border-muted)] pt-2.5 sm:border-0 sm:pt-0">
                  {!task.completed && (
                    <button
                      type="button"
                      onClick={() =>
                        startFocusSession({
                          targetType: "task",
                          targetId: task.id,
                          targetTitle: task.title,
                          targetDateKey: todayKey,
                          minutes: 25,
                        })
                      }
                      aria-label={`Focus 25m on ${task.title}`}
                      className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--tone-sky)] hover:bg-sky-500/10 sm:border-0 sm:bg-transparent"
                    >
                      <Timer className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditTask(task)}
                    aria-label={`Edit ${task.title}`}
                    className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] sm:border-0 sm:bg-transparent"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteTask(task.id).catch(() => {})}
                    aria-label={`Delete ${task.title}`}
                    className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:bg-rose-500/10 hover:text-[var(--tone-rose)] sm:border-0 sm:bg-transparent"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
            <label
              htmlFor="task-recurrence"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Recurrence
            </label>
            <select
              id="task-recurrence"
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as TaskRecurrence)}
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm outline-none focus:border-emerald-500"
            >
              <option value="none">One-time (no repeat)</option>
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays (Mon–Fri)</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>

          {/* Subtasks editor */}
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
                className="flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={handleAddSubtask}
                className="rounded-xl border border-[var(--border-default)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
              >
                Add
              </button>
            </div>
            {subtasks.length > 0 && (
              <ul className="space-y-1">
                {subtasks.map((st) => (
                  <li
                    key={st.id}
                    className="flex items-center justify-between rounded-lg bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
                  >
                    <span>{st.title}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSubtasks((prev) =>
                          prev.filter((item) => item.id !== st.id)
                        )
                      }
                      aria-label={`Remove ${st.title}`}
                      className="text-[var(--text-secondary)] hover:text-[var(--tone-rose)]"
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
