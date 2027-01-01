"use client";

import React, { useMemo, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import {
  addCalendarDays,
  formatDisplayDate,
  formatShortDate,
  getDeadlineStatus,
  toLocalDateKey,
} from "@/lib/dates";
import { generateTasksIcs } from "@/lib/ics";
import { triggerFileDownload } from "@/lib/download";
import {
  PlannerTask,
  Project,
  ProjectLink,
  ProjectStatus,
} from "@/types/tracker";
import { PageBanner } from "./PageBanner";
import { ModalDialog } from "./ModalDialog";
import {
  formatReminderLeadLabel,
  PRIORITY_BADGE,
  TaskEditorModal,
} from "./TaskEditorModal";
import {
  AlertOctagon,
  Archive,
  ArchiveRestore,
  Bell,
  Calendar,
  CheckCircle2,
  Circle,
  Download,
  Edit3,
  ExternalLink,
  FolderGit2,
  Link2,
  MessageSquarePlus,
  Plus,
  Search,
  Target,
  Trash2,
  X,
} from "lucide-react";

const STATUS_META: Record<
  ProjectStatus,
  { label: string; badgeClass: string }
> = {
  planned: {
    label: "Planned",
    badgeClass:
      "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]",
  },
  active: {
    label: "Active",
    badgeClass:
      "border-emerald-500/40 bg-emerald-500/15 text-[var(--tone-green)]",
  },
  on_hold: {
    label: "On Hold",
    badgeClass: "border-amber-500/40 bg-amber-500/15 text-[var(--tone-amber)]",
  },
  completed: {
    label: "Completed",
    badgeClass: "border-sky-500/40 bg-sky-500/15 text-[var(--tone-sky)]",
  },
};

type ProjectFilter = "active" | "completed" | "archived" | "all";

export function ProjectsView() {
  const {
    projects,
    tasks,
    goals,
    addProject,
    updateProject,
    toggleArchiveProject,
    addProjectProgressNote,
    removeProjectProgressNote,
    toggleTaskComplete,
    snoozeTask,
    deleteTask,
  } = useTracker();

  const [filter, setFilter] = useState<ProjectFilter>("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null
  );

  // Project create/edit modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("active");
  const [startDate, setStartDate] = useState(() => toLocalDateKey(new Date()));
  const [deadline, setDeadline] = useState("");
  const [links, setLinks] = useState<ProjectLink[]>([]);
  const [newLinkLabel, setNewLinkLabel] = useState("");
  const [newLinkUrl, setNewLinkUrl] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [savingProject, setSavingProject] = useState(false);

  // Progress note form inside selected project
  const [noteDate, setNoteDate] = useState(() => toLocalDateKey(new Date()));
  const [noteSummary, setNoteSummary] = useState("");
  const [noteBlocker, setNoteBlocker] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  // Shared Task / Reminder modal synced to personal timeline
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<PlannerTask | null>(null);
  const [taskModalReminderDefault, setTaskModalReminderDefault] =
    useState(false);

  const todayKey = toLocalDateKey(new Date());

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (filter === "archived") {
        if (!p.archived) return false;
      } else if (filter === "completed") {
        if (p.archived || p.status !== "completed") return false;
      } else if (filter === "active") {
        if (p.archived || p.status === "completed") return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.notes.some(
          (n) =>
            n.summary.toLowerCase().includes(q) ||
            n.blocker.toLowerCase().includes(q)
        )
      );
    });
  }, [projects, filter, searchQuery]);

  const activeSelectedProject = useMemo(() => {
    if (selectedProjectId) {
      const exact = projects.find((p) => p.id === selectedProjectId);
      if (exact) return exact;
    }
    return filteredProjects[0] || projects[0] || null;
  }, [projects, filteredProjects, selectedProjectId]);

  const projectTasks = useMemo(() => {
    if (!activeSelectedProject) return [];
    return tasks
      .filter((t) => t.projectId === activeSelectedProject.id)
      .sort((a, b) => a.deadline.localeCompare(b.deadline));
  }, [tasks, activeSelectedProject]);

  const linkedGoals = useMemo(() => {
    if (!activeSelectedProject) return [];
    return goals.filter((g) =>
      (g.linkedProjectIds || []).includes(activeSelectedProject.id)
    );
  }, [goals, activeSelectedProject]);

  type TimelineEntry =
    | { kind: "note"; sortKey: string; note: Project["notes"][number] }
    | { kind: "task"; sortKey: string; task: PlannerTask };

  const unifiedTimeline = useMemo<TimelineEntry[]>(() => {
    if (!activeSelectedProject) return [];
    const items: TimelineEntry[] = [];
    for (const note of activeSelectedProject.notes) {
      items.push({ kind: "note", sortKey: note.date, note });
    }
    for (const task of projectTasks) {
      items.push({
        kind: "task",
        sortKey: task.deadline.split("T")[0],
        task,
      });
    }
    return items.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  }, [activeSelectedProject, projectTasks]);

  const openNewProject = () => {
    setEditingProject(null);
    setName("");
    setDescription("");
    setStatus("active");
    setStartDate(todayKey);
    setDeadline("");
    setLinks([]);
    setNewLinkLabel("");
    setNewLinkUrl("");
    setLinkError(null);
    setEditorOpen(true);
  };

  const openEditProject = (p: Project) => {
    setEditingProject(p);
    setName(p.name);
    setDescription(p.description);
    setStatus(p.status);
    setStartDate(p.startDate);
    setDeadline(p.deadline || "");
    setLinks(p.links || []);
    setNewLinkLabel("");
    setNewLinkUrl("");
    setLinkError(null);
    setEditorOpen(true);
  };

  const handleAddLink = () => {
    const label = newLinkLabel.trim();
    const url = newLinkUrl.trim();
    if (!label || !url) return;
    if (!/^https?:\/\/.+/i.test(url)) {
      setLinkError("URL must start with https:// or http://");
      return;
    }
    setLinkError(null);
    setLinks((prev) => [
      ...prev,
      { id: `lnk_${Date.now()}_${prev.length}`, label, url },
    ]);
    setNewLinkLabel("");
    setNewLinkUrl("");
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSavingProject(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        status,
        startDate: startDate || todayKey,
        deadline: deadline || null,
        links,
      };
      if (editingProject) {
        await updateProject(editingProject.id, payload);
      } else {
        const createdId = await addProject(payload);
        if (createdId) setSelectedProjectId(createdId);
      }
      setEditorOpen(false);
    } catch {
      // Global banner shows error
    } finally {
      setSavingProject(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSelectedProject || !noteSummary.trim()) return;
    setSavingNote(true);
    try {
      await addProjectProgressNote(activeSelectedProject.id, {
        date: noteDate || todayKey,
        summary: noteSummary.trim(),
        blocker: noteBlocker.trim(),
      });
      setNoteSummary("");
      setNoteBlocker("");
    } catch {
      // Global banner shows error
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageBanner
        title="Project Log"
        subtitle="Track active builds, dated progress notes, blockers, and synced to-dos & reminders."
        icon={
          <FolderGit2 className="h-4 w-4 shrink-0 text-[var(--tone-green)]" />
        }
        actions={
          <button
            type="button"
            onClick={openNewProject}
            className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            New Project
          </button>
        }
      />

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "active", label: "Active" },
              { id: "completed", label: "Completed" },
              { id: "archived", label: "Archived" },
              { id: "all", label: "All" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`min-h-[34px] rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                filter === f.id
                  ? "bg-[var(--bg-subtle)] text-[var(--text-primary)] ring-1 ring-[var(--border-default)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
          <input
            type="text"
            aria-label="Search projects and progress notes"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects or blockers..."
            className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center">
          <FolderGit2 className="mx-auto h-8 w-8 text-[var(--text-secondary)]" />
          <h2 className="mt-3 text-sm font-semibold">No projects logged yet</h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-[var(--text-secondary)]">
            Create a project to keep dated build updates, blockers, links, and
            project reminders synced with your personal planner.
          </p>
          <button
            type="button"
            onClick={openNewProject}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <Plus className="h-4 w-4" />
            Start First Project
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
          {/* Project List Sidebar */}
          <div className="space-y-2.5">
            {filteredProjects.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] p-5 text-center text-xs text-[var(--text-secondary)]">
                No matching projects in this view.
              </div>
            ) : (
              filteredProjects.map((proj) => {
                const selected = activeSelectedProject?.id === proj.id;
                const openTasksCount = tasks.filter(
                  (t) => t.projectId === proj.id && !t.completed
                ).length;
                const latestBlocker = proj.notes.find((n) => n.blocker.trim());
                const meta = STATUS_META[proj.status];

                return (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => setSelectedProjectId(proj.id)}
                    className={`w-full rounded-2xl border p-3.5 text-left transition ${
                      selected
                        ? "border-emerald-500/60 bg-[var(--bg-surface)] ring-1 ring-emerald-500/30"
                        : "border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--text-secondary)]/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="min-w-0 truncate text-sm font-bold text-[var(--text-primary)]">
                        {proj.name}
                      </h2>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                      >
                        {proj.archived ? "Archived" : meta.label}
                      </span>
                    </div>
                    {proj.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                        {proj.description}
                      </p>
                    )}
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono-num text-[10px] text-[var(--text-secondary)]">
                      <span>{openTasksCount} open task(s)</span>
                      <span>· {proj.notes.length} note(s)</span>
                      {latestBlocker && (
                        <span className="inline-flex items-center gap-1 rounded bg-rose-500/10 px-1.5 py-0.5 font-sans font-semibold text-[var(--tone-rose)]">
                          <AlertOctagon className="h-2.5 w-2.5" />
                          Blocker
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Selected Project Detail & Synced Timeline */}
          {activeSelectedProject && (
            <section className="min-w-0 space-y-4">
              <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          STATUS_META[activeSelectedProject.status].badgeClass
                        }`}
                      >
                        {STATUS_META[activeSelectedProject.status].label}
                      </span>
                      {activeSelectedProject.archived && (
                        <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--tone-amber)]">
                          Archived ({activeSelectedProject.archivedAt})
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 font-mono-num text-[11px] text-[var(--text-secondary)]">
                        <Calendar className="h-3 w-3" />
                        Started {formatShortDate(activeSelectedProject.startDate)}
                        {activeSelectedProject.deadline
                          ? ` · Target ${formatShortDate(activeSelectedProject.deadline)}`
                          : ""}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-[var(--text-primary)] sm:text-lg">
                      {activeSelectedProject.name}
                    </h2>
                    {activeSelectedProject.description && (
                      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                        {activeSelectedProject.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                    <button
                      type="button"
                      disabled={
                        projectTasks.filter((t) => !t.completed).length === 0
                      }
                      onClick={() => {
                        const ics = generateTasksIcs(projectTasks, {
                          calendarName: activeSelectedProject.name,
                          projectNamesById: {
                            [activeSelectedProject.id]:
                              activeSelectedProject.name,
                          },
                        });
                        triggerFileDownload(
                          `${activeSelectedProject.name
                            .toLowerCase()
                            .replace(/[^a-z0-9]+/g, "-")}-${todayKey}.ics`,
                          ics,
                          "text/calendar;charset=utf-8"
                        );
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-sky-500/40 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5 text-[var(--tone-sky)]" />
                      .ics
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditProject(activeSelectedProject)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        toggleArchiveProject(
                          activeSelectedProject.id,
                          !activeSelectedProject.archived
                        ).catch(() => {})
                      }
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--tone-amber)]"
                    >
                      {activeSelectedProject.archived ? (
                        <>
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          Restore
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5" />
                          Archive
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Links & Linked Goals */}
                {(activeSelectedProject.links.length > 0 ||
                  linkedGoals.length > 0) && (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border-muted)] pt-3">
                    {activeSelectedProject.links.map((lnk) => (
                      <a
                        key={lnk.id}
                        href={lnk.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--tone-sky)] hover:border-sky-500/40"
                      >
                        <Link2 className="h-3 w-3" />
                        <span>{lnk.label}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                    {linkedGoals.map((g) => (
                      <span
                        key={g.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-[var(--tone-green)]"
                      >
                        <Target className="h-3 w-3" />
                        Goal: {g.title}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Add Progress Note + Synced Task / Reminder Actions */}
              <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MessageSquarePlus className="h-4 w-4 text-[var(--tone-green)]" />
                    <h3 className="text-sm font-semibold">
                      Log Progress Update &amp; Blockers
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTask(null);
                        setTaskModalReminderDefault(false);
                        setTaskModalOpen(true);
                      }}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-emerald-500/40"
                    >
                      <Plus className="h-3.5 w-3.5 text-[var(--tone-green)]" />
                      Add To-Do
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTask(null);
                        setTaskModalReminderDefault(true);
                        setTaskModalOpen(true);
                      }}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-[var(--tone-amber)] hover:bg-amber-500/20"
                    >
                      <Bell className="h-3.5 w-3.5" />
                      Add Reminder
                    </button>
                  </div>
                </div>

                <form onSubmit={handleAddNote} className="space-y-2.5">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[150px_1fr]">
                    <div>
                      <label htmlFor="pnote-date" className="sr-only">
                        Update date
                      </label>
                      <input
                        id="pnote-date"
                        type="date"
                        required
                        value={noteDate}
                        onChange={(e) =>
                          setNoteDate(e.target.value || todayKey)
                        }
                        className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-xs text-[var(--text-primary)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="pnote-summary" className="sr-only">
                        Progress summary
                      </label>
                      <input
                        id="pnote-summary"
                        type="text"
                        required
                        maxLength={1500}
                        value={noteSummary}
                        onChange={(e) => setNoteSummary(e.target.value)}
                        placeholder="What did you ship or progress on today?"
                        className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
                      />
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      aria-label="Optional blocker"
                      maxLength={1000}
                      value={noteBlocker}
                      onChange={(e) => setNoteBlocker(e.target.value)}
                      placeholder="Optional blocker (e.g., Waiting on API credentials)"
                      className="flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                    <button
                      type="submit"
                      disabled={savingNote}
                      className="min-h-[36px] shrink-0 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                    >
                      {savingNote ? "Adding..." : "Add Update"}
                    </button>
                  </div>
                </form>
              </div>

              {/* Unified Project Timeline (Progress Notes + Single-Source Synced Tasks/Reminders) */}
              <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    Project Timeline ({unifiedTimeline.length})
                  </h3>
                  <span className="text-[11px] text-[var(--text-secondary)]">
                    To-dos &amp; reminders stay synced with Personal Planner
                  </span>
                </div>

                {unifiedTimeline.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)]">
                    No updates, blockers, or project tasks recorded yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {unifiedTimeline.map((item) => {
                      if (item.kind === "note") {
                        return (
                          <div
                            key={`note-${item.note.id}`}
                            className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono-num text-[11px] font-semibold text-[var(--tone-sky)]">
                                    {formatDisplayDate(item.note.date)}
                                  </span>
                                  <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                                    Progress Note
                                  </span>
                                </div>
                                <p className="text-xs leading-relaxed text-[var(--text-primary)]">
                                  {item.note.summary}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  removeProjectProgressNote(
                                    activeSelectedProject.id,
                                    item.note.id
                                  ).catch(() => {})
                                }
                                aria-label={`Remove progress note from ${item.note.date}`}
                                className="rounded p-1 text-[var(--text-secondary)] hover:text-[var(--tone-rose)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            {item.note.blocker && (
                              <div className="mt-2 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-[var(--tone-rose)]">
                                <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                <span>
                                  <strong>Blocker:</strong> {item.note.blocker}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      }

                      const task = item.task;
                      const statusInfo = getDeadlineStatus(
                        task.deadline,
                        todayKey
                      );

                      return (
                        <div
                          key={`task-${task.id}`}
                          className="flex flex-col gap-2.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                toggleTaskComplete(task.id, !task.completed).catch(
                                  () => {}
                                )
                              }
                              aria-label={
                                task.completed
                                  ? `Reopen ${task.title}`
                                  : `Complete ${task.title}`
                              }
                              className="mt-0.5 shrink-0 text-[var(--text-secondary)] hover:text-[var(--tone-green)]"
                            >
                              {task.completed ? (
                                <CheckCircle2 className="h-4 w-4 text-[var(--tone-green)]" />
                              ) : (
                                <Circle className="h-4 w-4" />
                              )}
                            </button>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`text-xs font-semibold ${
                                    task.completed
                                      ? "line-through text-[var(--text-secondary)]"
                                      : "text-[var(--text-primary)]"
                                  }`}
                                >
                                  {task.title}
                                </span>
                                {task.isReminder && (
                                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--tone-amber)]">
                                    <Bell className="h-2.5 w-2.5" />
                                    Reminder (
                                    {formatReminderLeadLabel(
                                      task.reminderMinutesBefore
                                    )}
                                    )
                                  </span>
                                )}
                                <span
                                  className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${PRIORITY_BADGE[task.priority]}`}
                                >
                                  {task.priority}
                                </span>
                              </div>
                              <p className="mt-0.5 font-mono-num text-[11px] text-[var(--text-secondary)]">
                                {task.deadline}
                                {!task.completed ? ` · ${statusInfo.label}` : ""}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center justify-end gap-1.5">
                            {!task.completed && (
                              <button
                                type="button"
                                onClick={() =>
                                  snoozeTask(
                                    task.id,
                                    addCalendarDays(todayKey, 1)
                                  ).catch(() => {})
                                }
                                className="rounded-lg border border-[var(--border-default)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                +1d
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTask(task);
                                setTaskModalReminderDefault(
                                  Boolean(task.isReminder)
                                );
                                setTaskModalOpen(true);
                              }}
                              aria-label={`Edit ${task.title}`}
                              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteTask(task.id).catch(() => {})}
                              aria-label={`Delete ${task.title}`}
                              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:text-[var(--tone-rose)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Create / Edit Project Modal */}
      <ModalDialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingProject ? "Edit Project" : "New Project"}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveProject} className="space-y-4">
          <div>
            <label
              htmlFor="proj-name"
              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Project Name *
            </label>
            <input
              id="proj-name"
              type="text"
              required
              autoFocus
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., 2027 Tracker v2"
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor="proj-desc"
              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Description
            </label>
            <textarea
              id="proj-desc"
              rows={2}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Scope, goals, and key deliverables..."
              className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="proj-status"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Status
              </label>
              <select
                id="proj-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm outline-none focus:border-emerald-500"
              >
                <option value="planned">Planned</option>
                <option value="active">Active</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="proj-start"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Start Date
              </label>
              <input
                id="proj-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value || todayKey)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label
                htmlFor="proj-deadline"
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Deadline (optional)
              </label>
              <input
                id="proj-deadline"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Links editor */}
          <div className="space-y-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              Links ({links.length})
            </span>
            {links.map((lnk) => (
              <div
                key={lnk.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              >
                <span className="truncate">
                  <strong>{lnk.label}:</strong>{" "}
                  <span className="text-[var(--text-secondary)]">
                    {lnk.url}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setLinks((prev) => prev.filter((item) => item.id !== lnk.id))
                  }
                  aria-label={`Remove link ${lnk.label}`}
                  className="text-[var(--text-secondary)] hover:text-[var(--tone-rose)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[120px_1fr_auto]">
              <input
                type="text"
                aria-label="Link label"
                value={newLinkLabel}
                onChange={(e) => setNewLinkLabel(e.target.value)}
                placeholder="GitHub / Doc"
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              />
              <input
                type="url"
                aria-label="Link URL"
                value={newLinkUrl}
                onChange={(e) => setNewLinkUrl(e.target.value)}
                placeholder="https://..."
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleAddLink}
                className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg-subtle)]"
              >
                Add
              </button>
            </div>
            {linkError && (
              <p className="text-[11px] text-[var(--tone-rose)]">{linkError}</p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="rounded-xl border border-[var(--border-default)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingProject}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {savingProject
                ? "Saving..."
                : editingProject
                ? "Save Changes"
                : "Create Project"}
            </button>
          </div>
        </form>
      </ModalDialog>

      <TaskEditorModal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        editingTask={editingTask}
        defaultProjectId={activeSelectedProject?.id || null}
        defaultIsReminder={taskModalReminderDefault}
      />
    </div>
  );
}
