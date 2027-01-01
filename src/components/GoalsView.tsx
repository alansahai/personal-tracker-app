"use client";

import React, { useMemo, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import { Goal, GoalMilestone, GoalPeriod } from "@/types/tracker";
import {
  computeGoalProgress,
  getDefaultGoalTargetDate,
  GoalHealthStatus,
} from "@/lib/goals";
import { formatShortDate, toLocalDateKey } from "@/lib/dates";
import { formatScheduleLabel } from "@/lib/scoring";
import { ModalDialog } from "./ModalDialog";
import { PageBanner } from "./PageBanner";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Flag,
  FolderGit2,
  Layers,
  Pencil,
  Plus,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";

const PERIOD_OPTIONS: { value: GoalPeriod; label: string }[] = [
  { value: "annual", label: "Annual" },
  { value: "Q1", label: "Q1 (Jan-Mar)" },
  { value: "Q2", label: "Q2 (Apr-Jun)" },
  { value: "Q3", label: "Q3 (Jul-Sep)" },
  { value: "Q4", label: "Q4 (Oct-Dec)" },
];

function StatusBadge({
  status,
  label,
}: {
  status: GoalHealthStatus;
  label: string;
}) {
  if (status === "completed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--tone-green)]">
        <CheckCircle2 className="h-3 w-3" />
        {label}
      </span>
    );
  }
  if (status === "behind") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--tone-amber)]">
        <AlertTriangle className="h-3 w-3" />
        {label}
      </span>
    );
  }
  if (status === "upcoming") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
        <Clock className="h-3 w-3" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--tone-sky)]">
      <TrendingUp className="h-3 w-3" />
      {label}
    </span>
  );
}

export function GoalsView() {
  const {
    goals,
    habits,
    tasks,
    projects,
    logsByDate,
    restDaysByDate,
    selectedYear,
    setSelectedYear,
    availableYears,
    addGoal,
    updateGoal,
    toggleGoalMilestone,
    deleteGoal,
    toggleTaskComplete,
  } = useTracker();

  const [periodFilter, setPeriodFilter] = useState<"all" | GoalPeriod>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [inlineMilestoneText, setInlineMilestoneText] = useState<
    Record<string, string>
  >({});

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [year, setYear] = useState<number>(selectedYear);
  const [period, setPeriod] = useState<GoalPeriod>("annual");
  const [targetDate, setTargetDate] = useState<string>(
    getDefaultGoalTargetDate(selectedYear, "annual")
  );
  const [linkedHabitIds, setLinkedHabitIds] = useState<string[]>([]);
  const [linkedTaskIds, setLinkedTaskIds] = useState<string[]>([]);
  const [linkedProjectIds, setLinkedProjectIds] = useState<string[]>([]);
  const [milestones, setMilestones] = useState<GoalMilestone[]>([]);
  const [newMilestoneTitle, setNewMilestoneTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const todayKey = toLocalDateKey(new Date());

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived),
    [habits]
  );

  const openCreateModal = () => {
    setEditingGoal(null);
    setTitle("");
    setDescription("");
    setYear(selectedYear);
    setPeriod("annual");
    setTargetDate(getDefaultGoalTargetDate(selectedYear, "annual"));
    setLinkedHabitIds([]);
    setLinkedTaskIds([]);
    setLinkedProjectIds([]);
    setMilestones([]);
    setNewMilestoneTitle("");
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (goal: Goal) => {
    setEditingGoal(goal);
    setTitle(goal.title);
    setDescription(goal.description);
    setYear(goal.year);
    setPeriod(goal.period);
    setTargetDate(goal.targetDate);
    setLinkedHabitIds(goal.linkedHabitIds);
    setLinkedTaskIds(goal.linkedTaskIds);
    setLinkedProjectIds(goal.linkedProjectIds || []);
    setMilestones(goal.milestones);
    setNewMilestoneTitle("");
    setFormError(null);
    setModalOpen(true);
  };

  const handlePeriodChange = (nextPeriod: GoalPeriod, targetYear = year) => {
    setPeriod(nextPeriod);
    if (!editingGoal) {
      setTargetDate(getDefaultGoalTargetDate(targetYear, nextPeriod));
    }
  };

  const handleYearChange = (nextYear: number) => {
    setYear(nextYear);
    if (!editingGoal) {
      setTargetDate(getDefaultGoalTargetDate(nextYear, period));
    }
  };

  const toggleLinkId = (
    id: string,
    list: string[],
    setter: (next: string[]) => void
  ) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleAddDraftMilestone = () => {
    const trimmed = newMilestoneTitle.trim();
    if (!trimmed) return;
    setMilestones((prev) => [
      ...prev,
      {
        id: `ms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: trimmed,
        done: false,
      },
    ]);
    setNewMilestoneTitle("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError("Please enter a goal title.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editingGoal) {
        await updateGoal(editingGoal.id, {
          title: cleanTitle,
          description: description.trim(),
          year,
          period,
          targetDate,
          linkedHabitIds,
          linkedTaskIds,
          linkedProjectIds,
          milestones,
        });
      } else {
        await addGoal({
          title: cleanTitle,
          description: description.trim(),
          year,
          period,
          targetDate,
          linkedHabitIds,
          linkedTaskIds,
          linkedProjectIds,
          milestones,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save goal."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddInlineMilestone = async (goal: Goal) => {
    const raw = (inlineMilestoneText[goal.id] || "").trim();
    if (!raw) return;
    const nextMilestones: GoalMilestone[] = [
      ...goal.milestones,
      {
        id: `ms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: raw,
        done: false,
      },
    ];
    await updateGoal(goal.id, { milestones: nextMilestones });
    setInlineMilestoneText((prev) => ({ ...prev, [goal.id]: "" }));
  };

  const evaluatedGoals = useMemo(() => {
    return goals
      .filter((g) => g.year === selectedYear)
      .filter((g) => periodFilter === "all" || g.period === periodFilter)
      .map((goal) => ({
        goal,
        eval: computeGoalProgress(
          goal,
          habits,
          tasks,
          logsByDate,
          restDaysByDate,
          todayKey,
          projects
        ),
      }));
  }, [goals, habits, tasks, projects, logsByDate, restDaysByDate, selectedYear, periodFilter, todayKey]);

  const summary = useMemo(() => {
    let completed = 0;
    let onTrack = 0;
    let behind = 0;
    for (const item of evaluatedGoals) {
      if (item.eval.status === "completed") completed++;
      else if (item.eval.status === "behind") behind++;
      else if (item.eval.status === "on_track") onTrack++;
    }
    return {
      total: evaluatedGoals.length,
      completed,
      onTrack,
      behind,
    };
  }, [evaluatedGoals]);

  const habitById = useMemo(
    () => new Map(habits.map((h) => [h.id, h])),
    [habits]
  );
  const taskById = useMemo(
    () => new Map(tasks.map((t) => [t.id, t])),
    [tasks]
  );
  const projectById = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  return (
    <div className="space-y-5">
      <PageBanner
        title="Goals & Milestones"
        subtitle="Connect annual and quarterly objectives directly to your habits and planner deliverables."
        icon={
          <Target className="h-4 w-4 shrink-0 text-[var(--tone-green)]" />
        }
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            New Goal
          </button>
        }
      />

      {/* Filters + Year selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 sm:p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPeriodFilter("all")}
            className={`min-h-[34px] rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              periodFilter === "all"
                ? "bg-[var(--bg-subtle)] text-[var(--text-primary)] ring-1 ring-[var(--border-default)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)]"
            }`}
          >
            All ({goals.filter((g) => g.year === selectedYear).length})
          </button>
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setPeriodFilter(opt.value)}
              className={`min-h-[34px] rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                periodFilter === opt.value
                  ? "bg-[var(--bg-subtle)] text-[var(--text-primary)] ring-1 ring-[var(--border-default)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)]"
              }`}
            >
              {opt.value === "annual" ? "Annual" : opt.value}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="goals-year-select"
            className="text-xs text-[var(--text-secondary)]"
          >
            Year
          </label>
          <select
            id="goals-year-select"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="min-h-[34px] rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono-num text-xs font-semibold text-[var(--text-primary)]"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">
            Showing
          </p>
          <p className="mt-1 font-mono-num text-lg font-bold text-[var(--text-primary)]">
            {summary.total} {summary.total === 1 ? "goal" : "goals"}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">
            On Track
          </p>
          <p className="mt-1 font-mono-num text-lg font-bold text-[var(--tone-sky)]">
            {summary.onTrack}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">
            Needs Focus
          </p>
          <p className="mt-1 font-mono-num text-lg font-bold text-[var(--tone-amber)]">
            {summary.behind}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5">
          <p className="text-[11px] font-medium text-[var(--text-secondary)]">
            Completed
          </p>
          <p className="mt-1 font-mono-num text-lg font-bold text-[var(--tone-green)]">
            {summary.completed}
          </p>
        </div>
      </div>

      {/* Goals list */}
      {evaluatedGoals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center">
          <Flag className="mx-auto h-8 w-8 text-[var(--text-secondary)]" />
          <h2 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
            No {periodFilter === "all" ? "" : `${periodFilter} `}goals in{" "}
            {selectedYear} yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-[var(--text-secondary)]">
            Set an annual theme or quarterly milestone and link existing habits
            and tasks so progress updates automatically as you log each day.
          </p>
          <button
            type="button"
            onClick={openCreateModal}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <Plus className="h-4 w-4" />
            Create Goal for {selectedYear}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {evaluatedGoals.map(({ goal, eval: result }) => {
            const linkedHabitsList = goal.linkedHabitIds
              .map((id) => habitById.get(id))
              .filter((x): x is NonNullable<typeof x> => Boolean(x));
            const linkedTasksList = goal.linkedTaskIds
              .map((id) => taskById.get(id))
              .filter((x): x is NonNullable<typeof x> => Boolean(x));
            const linkedProjectsList = (goal.linkedProjectIds || [])
              .map((id) => projectById.get(id))
              .filter((x): x is NonNullable<typeof x> => Boolean(x));

            const progressBarColor =
              result.status === "completed"
                ? "bg-emerald-500"
                : result.status === "behind"
                ? "bg-amber-500"
                : "bg-sky-500";

            return (
              <article
                key={goal.id}
                className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                        <Layers className="h-3 w-3" />
                        {goal.period === "annual"
                          ? `Annual ${goal.year}`
                          : `${goal.period} ${goal.year}`}
                      </span>
                      <StatusBadge
                        status={result.status}
                        label={result.statusLabel}
                      />
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                        <Calendar className="h-3 w-3" />
                        Target {formatShortDate(result.periodEndKey)}
                      </span>
                    </div>

                    <h2 className="text-base font-bold text-[var(--text-primary)]">
                      {goal.title}
                    </h2>
                    {goal.description && (
                      <p className="text-xs text-[var(--text-secondary)]">
                        {goal.description}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center justify-end gap-1.5 border-t border-[var(--border-muted)] pt-2.5 sm:border-0 sm:pt-0">
                    <button
                      type="button"
                      onClick={() =>
                        updateGoal(goal.id, { completed: !goal.completed })
                      }
                      aria-label={
                        goal.completed
                          ? `Reopen goal ${goal.title}`
                          : `Mark goal ${goal.title} completed`
                      }
                      className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        goal.completed
                          ? "border-emerald-500/40 bg-emerald-500/15 text-[var(--tone-green)]"
                          : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      {goal.completed ? "Completed" : "Finish"}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(goal)}
                      aria-label={`Edit goal ${goal.title}`}
                      className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteGoal(goal.id)}
                      aria-label={`Delete goal ${goal.title}`}
                      className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:border-rose-500/40 hover:text-[var(--tone-rose)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="mt-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {result.progressPercent}% complete
                    </span>
                    <span className="text-[var(--text-secondary)]">
                      {result.statusDetail}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={result.progressPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${goal.title} progress`}
                    className="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]"
                  >
                    <div
                      className={`h-full rounded-full transition-all ${progressBarColor}`}
                      style={{ width: `${result.progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Milestones */}
                <div className="mt-4 space-y-2 border-t border-[var(--border-default)] pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      Milestones ({result.milestonesDone}/
                      {result.milestonesTotal})
                    </span>
                  </div>

                  {goal.milestones.length > 0 && (
                    <ul className="space-y-1.5">
                      {goal.milestones.map((ms) => (
                        <li key={ms.id}>
                          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs hover:border-[var(--text-secondary)]">
                            <input
                              type="checkbox"
                              checked={ms.done}
                              onChange={() =>
                                toggleGoalMilestone(goal.id, ms.id)
                              }
                              className="h-4 w-4 accent-emerald-500"
                            />
                            <span
                              className={
                                ms.done
                                  ? "flex-1 line-through text-[var(--text-secondary)]"
                                  : "flex-1 text-[var(--text-primary)]"
                              }
                            >
                              {ms.title}
                            </span>
                            {ms.targetDate && (
                              <span className="text-[11px] text-[var(--text-secondary)]">
                                {formatShortDate(ms.targetDate)}
                              </span>
                            )}
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={inlineMilestoneText[goal.id] || ""}
                      onChange={(e) =>
                        setInlineMilestoneText((prev) => ({
                          ...prev,
                          [goal.id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddInlineMilestone(goal);
                        }
                      }}
                      placeholder="Add quick milestone..."
                      aria-label={`Add milestone to ${goal.title}`}
                      className="flex-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddInlineMilestone(goal)}
                      className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {/* Linked Habits, Tasks & Projects */}
                {(linkedHabitsList.length > 0 ||
                  linkedTasksList.length > 0 ||
                  linkedProjectsList.length > 0) && (
                  <div className="mt-4 flex flex-wrap gap-4 border-t border-[var(--border-default)] pt-3 text-xs">
                    {linkedHabitsList.length > 0 && (
                      <div className="space-y-1">
                        <p className="font-semibold text-[var(--text-secondary)]">
                          Linked Habits (
                          {result.habitScorePercent !== null
                            ? `${result.habitScorePercent}% · ${result.habitCompletedUnits}/${result.habitExpectedUnits}`
                            : "—"}
                          )
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {linkedHabitsList.map((h) => (
                            <span
                              key={h.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] text-[var(--text-primary)]"
                            >
                              <span className="font-medium">{h.title}</span>
                              <span className="text-[var(--text-secondary)]">
                                · {formatScheduleLabel(h)}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {linkedTasksList.length > 0 && (
                      <div className="space-y-1">
                        <p className="font-semibold text-[var(--text-secondary)]">
                          Linked Tasks ({result.tasksDone}/{result.tasksTotal})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {linkedTasksList.map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() =>
                                toggleTaskComplete(t.id, !t.completed)
                              }
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] transition ${
                                t.completed
                                  ? "border-emerald-500/40 bg-emerald-500/10 text-[var(--tone-green)] line-through"
                                  : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--text-secondary)]"
                              }`}
                            >
                              <Check className="h-3 w-3" />
                              {t.title}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {linkedProjectsList.length > 0 && (
                      <div className="space-y-1">
                        <p className="font-semibold text-[var(--text-secondary)]">
                          Linked Projects ({result.projectsDone}/
                          {result.projectsTotal})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {linkedProjectsList.map((p) => (
                            <span
                              key={p.id}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] ${
                                p.status === "completed"
                                  ? "border-emerald-500/40 bg-emerald-500/10 text-[var(--tone-green)]"
                                  : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                              }`}
                            >
                              <FolderGit2 className="h-3 w-3" />
                              {p.name}
                              <span className="text-[var(--text-secondary)]">
                                · {p.status.replace("_", " ")}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGoal ? "Edit Goal" : "Create Goal"}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-[var(--tone-rose)]">
              {formError}
            </p>
          )}

          <div>
            <label
              htmlFor="goal-title"
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              Goal Title *
            </label>
            <input
              id="goal-title"
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Ship 3 production apps and read 12 books"
              className="mt-1 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="goal-desc"
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              Why it matters (optional)
            </label>
            <textarea
              id="goal-desc"
              rows={2}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Key outcomes or success criteria..."
              className="mt-1 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="goal-year"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Year
              </label>
              <input
                id="goal-year"
                type="number"
                min={2020}
                max={2100}
                value={year}
                onChange={(e) => handleYearChange(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label
                htmlFor="goal-period"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Period
              </label>
              <select
                id="goal-period"
                value={period}
                onChange={(e) =>
                  handlePeriodChange(e.target.value as GoalPeriod)
                }
                className="mt-1 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                {PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="goal-target-date"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Target Date
              </label>
              <input
                id="goal-target-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>

          {/* Milestones editor */}
          <div className="space-y-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              Milestones ({milestones.length})
            </span>
            {milestones.map((ms) => (
              <div
                key={ms.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              >
                <span className="truncate text-[var(--text-primary)]">
                  {ms.title}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setMilestones((prev) => prev.filter((m) => m.id !== ms.id))
                  }
                  className="text-[var(--text-secondary)] hover:text-[var(--tone-rose)]"
                  aria-label={`Remove milestone ${ms.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="flex gap-2">
              <input
                type="text"
                value={newMilestoneTitle}
                onChange={(e) => setNewMilestoneTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddDraftMilestone();
                  }
                }}
                placeholder="Add milestone step..."
                className="flex-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              />
              <button
                type="button"
                onClick={handleAddDraftMilestone}
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                Add
              </button>
            </div>
          </div>

          {/* Link Habits */}
          {activeHabits.length > 0 && (
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                Link Habits
              </span>
              <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-2.5">
                {activeHabits.map((h) => {
                  const selected = linkedHabitIds.includes(h.id);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() =>
                        toggleLinkId(h.id, linkedHabitIds, setLinkedHabitIds)
                      }
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        selected
                          ? "border-emerald-500/50 bg-emerald-500/15 text-[var(--tone-green)]"
                          : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {selected ? "✓ " : ""}
                      {h.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Link Tasks */}
          {tasks.length > 0 && (
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                Link Planner Tasks
              </span>
              <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-2.5">
                {tasks.map((t) => {
                  const selected = linkedTaskIds.includes(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        toggleLinkId(t.id, linkedTaskIds, setLinkedTaskIds)
                      }
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        selected
                          ? "border-sky-500/50 bg-sky-500/15 text-[var(--tone-sky)]"
                          : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {selected ? "✓ " : ""}
                      {t.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Link Projects */}
          {projects.filter((p) => !p.archived || linkedProjectIds.includes(p.id))
            .length > 0 && (
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                Link Projects
              </span>
              <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-2.5">
                {projects
                  .filter((p) => !p.archived || linkedProjectIds.includes(p.id))
                  .map((p) => {
                    const selected = linkedProjectIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          toggleLinkId(
                            p.id,
                            linkedProjectIds,
                            setLinkedProjectIds
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          selected
                            ? "border-emerald-500/50 bg-emerald-500/15 text-[var(--tone-green)]"
                            : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {selected ? "✓ " : ""}
                        {p.name}
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-[var(--border-default)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)]"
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
                : editingGoal
                ? "Save Changes"
                : "Create Goal"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
