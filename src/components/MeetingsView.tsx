"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import {
  addCalendarDays,
  formatDisplayDate,
  toLocalDateKey,
} from "@/lib/dates";
import {
  filterMeetings,
  formatMeetingTimeRange,
  getMeetingCategoryName,
  getMeetingCategoryTemplate,
  isMeetingNoteEmpty,
} from "@/lib/meetings";
import {
  MeetingActionItem,
  MeetingNote,
} from "@/types/tracker";
import { PageBanner } from "./PageBanner";
import { ModalDialog } from "./ModalDialog";
import { MeetingCategorySelect } from "./MeetingCategorySelect";
import { MeetingExportModal } from "./MeetingExportModal";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Edit3,
  ListChecks,
  MapPin,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";

type EditorSubTab = "minutes" | "actions" | "details";

function extractTimeHHMM(iso: string | null): string | null {
  if (!iso || !iso.includes("T")) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
}

function nowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
}

interface DraftState {
  title: string;
  categoryId: string;
  groupName: string;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  attendees: string[];
  agenda: string;
  minutes: string;
  decisions: string[];
  actionItems: MeetingActionItem[];
  tags: string[];
  projectId: string;
  goalId: string;
}

function draftFromMeeting(m: MeetingNote): DraftState {
  return {
    title: m.title,
    categoryId: m.categoryId,
    groupName: m.groupName,
    date: m.date,
    startTime: m.startTime || "",
    endTime: m.endTime || "",
    location: m.location,
    attendees: [...m.attendees],
    agenda: m.agenda,
    minutes: m.minutes,
    decisions: [...m.decisions],
    actionItems: m.actionItems.map((a) => ({ ...a })),
    tags: [...m.tags],
    projectId: m.projectId || "",
    goalId: m.goalId || "",
  };
}

export function MeetingsView() {
  const {
    profile,
    meetings,
    meetingSettings,
    projects,
    goals,
    calendarEvents,
    addMeetingNote,
    updateMeetingNote,
    toggleArchiveMeeting,
    deleteMeetingNote,
    addMeetingCategory,
    pushMeetingActionItemToTask,
  } = useTracker();

  const todayKey = toLocalDateKey(new Date());

  // List filters
  const [statusFilter, setStatusFilter] = useState<"active" | "archived">(
    "active"
  );
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Selected meeting & mobile pane toggle
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileShowEditor, setMobileShowEditor] = useState(false);
  const [subTab, setSubTab] = useState<EditorSubTab>("minutes");

  // New meeting modal
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategoryId, setNewCategoryId] = useState("office");
  const [newGroupName, setNewGroupName] = useState("");
  const [newDate, setNewDate] = useState(todayKey);
  const [newStartTime, setNewStartTime] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [applyStarterTemplate, setApplyStarterTemplate] = useState(true);
  const [creating, setCreating] = useState(false);

  // Calendar import modal
  const [calendarPickerOpen, setCalendarPickerOpen] = useState(false);

  // Export modal & confirm delete modal
  const [exportOpen, setExportOpen] = useState(false);
  const [deleteConfirmTarget, setDeleteConfirmTarget] =
    useState<MeetingNote | null>(null);

  // Inline list editors inside draft
  const [decisionInput, setDecisionInput] = useState("");
  const [actionText, setActionText] = useState("");
  const [actionAssignee, setActionAssignee] = useState("");
  const [actionDueDate, setActionDueDate] = useState("");
  const [attendeeInput, setAttendeeInput] = useState("");
  const [tagInput, setTagInput] = useState("");
  const [pushingActionId, setPushingActionId] = useState<string | null>(null);

  const filteredMeetings = useMemo(
    () =>
      filterMeetings(meetings, {
        status: statusFilter,
        categoryId: categoryFilter,
        query: searchQuery,
      }),
    [meetings, statusFilter, categoryFilter, searchQuery]
  );

  const activeMeeting = useMemo(() => {
    if (selectedId) {
      const found = meetings.find((m) => m.id === selectedId);
      if (found) return found;
    }
    return filteredMeetings[0] || null;
  }, [meetings, selectedId, filteredMeetings]);

  // Autosave draft state
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">(
    "idle"
  );
  const timerRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const latestDraftRef = useRef<{ id: string; draft: DraftState } | null>(null);

  const buildUpdatePayload = (d: DraftState): Partial<MeetingNote> => ({
    title: d.title.trim() || "Untitled Meeting",
    categoryId: d.categoryId || "other",
    groupName: d.groupName.trim(),
    date: d.date || todayKey,
    startTime: d.startTime.trim() || null,
    endTime: d.endTime.trim() || null,
    location: d.location.trim(),
    attendees: d.attendees,
    agenda: d.agenda,
    minutes: d.minutes,
    decisions: d.decisions,
    actionItems: d.actionItems,
    tags: d.tags,
    projectId: d.projectId || null,
    goalId: d.goalId || null,
  });

  const flushAutosave = useCallback(async () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!dirtyRef.current || !latestDraftRef.current) return;
    const { id, draft: pending } = latestDraftRef.current;
    dirtyRef.current = false;
    setSaveState("saving");
    try {
      await updateMeetingNote(id, buildUpdatePayload(pending));
      setSaveState("saved");
    } catch {
      dirtyRef.current = true;
      setSaveState("idle");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [updateMeetingNote, todayKey]);

  // Load selected meeting into editor draft when selection changes
  const activeId = activeMeeting?.id ?? null;
  useEffect(() => {
    if (!activeMeeting) {
      setDraft(null);
      latestDraftRef.current = null;
      dirtyRef.current = false;
      setSaveState("idle");
      return;
    }
    const nextDraft = draftFromMeeting(activeMeeting);
    setDraft(nextDraft);
    latestDraftRef.current = { id: activeMeeting.id, draft: nextDraft };
    dirtyRef.current = false;
    setSaveState("idle");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  // Sync external updates (like linkedTaskId updates from pushMeetingActionItemToTask) when not actively editing text
  useEffect(() => {
    if (!activeMeeting || dirtyRef.current) return;
    setDraft((prev) => {
      if (!prev) return draftFromMeeting(activeMeeting);
      return {
        ...prev,
        actionItems: activeMeeting.actionItems.map((a) => ({ ...a })),
        archived: activeMeeting.archived,
      } as DraftState;
    });
  }, [activeMeeting]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      if (dirtyRef.current && latestDraftRef.current) {
        const { id, draft: pending } = latestDraftRef.current;
        void updateMeetingNote(id, buildUpdatePayload(pending)).catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [updateMeetingNote]);

  const scheduleDraftChange = (updater: (prev: DraftState) => DraftState) => {
    if (!activeMeeting) return;
    setDraft((prev) => {
      const base = prev || draftFromMeeting(activeMeeting);
      const next = updater(base);
      latestDraftRef.current = { id: activeMeeting.id, draft: next };
      dirtyRef.current = true;
      setSaveState("saving");
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        void flushAutosave();
      }, 850);
      return next;
    });
  };

  const handleSelectMeeting = async (id: string) => {
    if (dirtyRef.current) {
      await flushAutosave();
    }
    setSelectedId(id);
    setMobileShowEditor(true);
  };

  const handleOpenNewModal = (presetCat?: string) => {
    setNewTitle("");
    setNewCategoryId(
      presetCat || meetingSettings.categories[0]?.id || "office"
    );
    setNewGroupName("");
    setNewDate(todayKey);
    setNewStartTime(nowHHMM());
    setNewLocation("");
    setApplyStarterTemplate(true);
    setNewModalOpen(true);
  };

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      if (dirtyRef.current) await flushAutosave();
      const tpl = getMeetingCategoryTemplate(newCategoryId);
      const createdId = await addMeetingNote({
        title: newTitle.trim(),
        categoryId: newCategoryId || "other",
        groupName: newGroupName.trim(),
        date: newDate || todayKey,
        startTime: newStartTime.trim() || null,
        endTime: null,
        location: newLocation.trim(),
        attendees: [],
        agenda: applyStarterTemplate ? tpl.agendaStarter : "",
        minutes: applyStarterTemplate ? tpl.minutesStarter : "",
        decisions: [],
        actionItems: [],
        tags: [],
        projectId: null,
        goalId: null,
        calendarEventId: null,
      });
      setStatusFilter("active");
      setCategoryFilter("all");
      if (createdId) {
        setSelectedId(createdId);
        setMobileShowEditor(true);
        setSubTab("minutes");
      }
      setNewModalOpen(false);
    } catch {
      // Global banner surfaces write errors
    } finally {
      setCreating(false);
    }
  };

  const upcomingCalendarEvents = useMemo(() => {
    const startWindow = addCalendarDays(todayKey, -7);
    const endWindow = addCalendarDays(todayKey, 30);
    return calendarEvents.filter(
      (ev) => !ev.isBirthday && ev.endDate >= startWindow && ev.startDate <= endWindow
    );
  }, [calendarEvents, todayKey]);

  const handleCreateFromCalendarEvent = async (
    ev: (typeof calendarEvents)[number]
  ) => {
    if (dirtyRef.current) await flushAutosave();
    const guessedCat =
      ev.title.toLowerCase().includes("church") ||
      ev.title.toLowerCase().includes("worship") ||
      ev.title.toLowerCase().includes("youth")
        ? "church"
        : ev.title.toLowerCase().includes("class") ||
          ev.title.toLowerCase().includes("college") ||
          ev.title.toLowerCase().includes("lab") ||
          ev.title.toLowerCase().includes("exam")
        ? "college"
        : "office";
    const categoryId = meetingSettings.categories.some(
      (c) => c.id === guessedCat
    )
      ? guessedCat
      : meetingSettings.categories[0]?.id || "other";
    const tpl = getMeetingCategoryTemplate(categoryId);
    const createdId = await addMeetingNote({
      title: ev.title,
      categoryId,
      groupName: ev.calendarName || "",
      date: ev.startDate,
      startTime: extractTimeHHMM(ev.startDateTime),
      endTime: extractTimeHHMM(ev.endDateTime),
      location: ev.location || "",
      attendees: [],
      agenda: ev.description ? ev.description.slice(0, 1000) : tpl.agendaStarter,
      minutes: tpl.minutesStarter,
      decisions: [],
      actionItems: [],
      tags: [],
      projectId: null,
      goalId: null,
      calendarEventId: ev.googleEventId,
    });
    setCalendarPickerOpen(false);
    setStatusFilter("active");
    if (createdId) {
      setSelectedId(createdId);
      setMobileShowEditor(true);
      setSubTab("minutes");
    }
  };

  const handleRequestDelete = async () => {
    if (!activeMeeting || !draft) return;
    if (dirtyRef.current) await flushAutosave();
    const previewMerged: MeetingNote = {
      ...activeMeeting,
      ...buildUpdatePayload(draft),
    };
    if (isMeetingNoteEmpty(previewMerged)) {
      const deletingId = activeMeeting.id;
      await deleteMeetingNote(deletingId);
      if (selectedId === deletingId) setSelectedId(null);
      setMobileShowEditor(false);
      return;
    }
    setDeleteConfirmTarget(previewMerged);
  };

  const addDecision = () => {
    const clean = decisionInput.trim();
    if (!clean) return;
    scheduleDraftChange((d) => ({
      ...d,
      decisions: [...d.decisions, clean].slice(0, 50),
    }));
    setDecisionInput("");
  };

  const addActionItem = () => {
    const clean = actionText.trim();
    if (!clean) return;
    const newItem: MeetingActionItem = {
      id: `act_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 6)}`,
      text: clean.slice(0, 300),
      assignee: actionAssignee.trim().slice(0, 80),
      dueDate: actionDueDate || null,
      completed: false,
      linkedTaskId: null,
    };
    scheduleDraftChange((d) => ({
      ...d,
      actionItems: [...d.actionItems, newItem].slice(0, 60),
    }));
    setActionText("");
    setActionAssignee("");
    setActionDueDate("");
  };

  const addAttendee = () => {
    const parts = attendeeInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    scheduleDraftChange((d) => ({
      ...d,
      attendees: Array.from(new Set([...d.attendees, ...parts])).slice(0, 50),
    }));
    setAttendeeInput("");
  };

  const addTag = () => {
    const clean = tagInput.trim().toLowerCase().replace(/^#/, "").slice(0, 40);
    if (!clean) return;
    scheduleDraftChange((d) => ({
      ...d,
      tags: Array.from(new Set([...d.tags, clean])).slice(0, 15),
    }));
    setTagInput("");
  };

  const activeCategoryMeta = draft
    ? getMeetingCategoryTemplate(draft.categoryId)
    : getMeetingCategoryTemplate("office");

  const activeExportSnapshot: MeetingNote | null =
    activeMeeting && draft
      ? {
          ...activeMeeting,
          ...buildUpdatePayload(draft),
        }
      : activeMeeting;

  return (
    <div className="space-y-5">
      <PageBanner
        title="Meeting Notes & MoM"
        subtitle="Capture Church, College, or Office minutes live — sync action items to Planner and share styled App-UI PNG/PDF summaries."
        icon={
          <ClipboardList className="h-4 w-4 shrink-0 text-[var(--tone-green)]" />
        }
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
            <button
              type="button"
              onClick={() => setCalendarPickerOpen(true)}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--tone-sky)]"
            >
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--tone-sky)]" />
              From Calendar
            </button>
            <button
              type="button"
              onClick={() => handleOpenNewModal()}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <Plus className="h-4 w-4 shrink-0" />
              New Meeting
            </button>
          </div>
        }
      />

      {/* Category & Search Controls */}
      <div className="space-y-2.5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 sm:p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1 sm:flex">
            {(["active", "archived"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setMobileShowEditor(false);
                }}
                className={`min-h-[32px] rounded-lg px-3 py-1 text-xs font-semibold capitalize transition ${
                  statusFilter === st
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {st} (
                {
                  meetings.filter((m) =>
                    st === "active" ? !m.archived : m.archived
                  ).length
                }
                )
              </button>
            ))}
          </div>

          <div className="relative min-w-0 sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <input
              type="text"
              aria-label="Search meeting notes"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, minutes, decisions..."
              className="min-h-[36px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] py-1.5 pl-9 pr-3 text-xs outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        {/* Dynamic DB Category Chips */}
        <div className="flex flex-wrap gap-1.5 border-t border-[var(--border-muted)] pt-2.5">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`min-h-[28px] rounded-full px-3 py-1 text-[11px] font-medium transition ${
              categoryFilter === "all"
                ? "bg-emerald-500/15 text-[var(--tone-green)] ring-1 ring-emerald-500/40"
                : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            All Categories
          </button>
          {meetingSettings.categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`min-h-[28px] rounded-full px-3 py-1 text-[11px] font-medium transition ${
                categoryFilter === cat.id
                  ? "bg-emerald-500/15 text-[var(--tone-green)] ring-1 ring-emerald-500/40"
                  : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Responsive List + Live Editor */}
      {filteredMeetings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center">
          <p className="text-sm font-semibold">
            {statusFilter === "archived"
              ? "No archived meetings."
              : "No meeting notes yet."}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {statusFilter === "archived"
              ? "Archived minutes stay preserved here until restored or deleted."
              : "Start a meeting note for Church, College, Office, or any custom group."}
          </p>
          {statusFilter === "active" && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {meetingSettings.categories.slice(0, 3).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleOpenNewModal(cat.id)}
                  className="min-h-[34px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:border-emerald-500/50 hover:text-[var(--tone-green)]"
                >
                  + {cat.name} Meeting
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-[310px_minmax(0,1fr)]">
          {/* Meetings List */}
          <aside
            className={`space-y-2 ${
              mobileShowEditor && activeMeeting ? "hidden md:block" : "block"
            }`}
          >
            {filteredMeetings.map((m) => {
              const selected = activeMeeting?.id === m.id;
              const catLabel = getMeetingCategoryName(
                m.categoryId,
                meetingSettings.categories
              );
              const doneActions = m.actionItems.filter((a) => a.completed).length;

              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void handleSelectMeeting(m.id)}
                  className={`w-full rounded-2xl border p-3.5 text-left transition ${
                    selected
                      ? "border-emerald-500/60 bg-emerald-500/10"
                      : "border-[var(--border-default)] bg-[var(--bg-surface)] hover:border-[var(--text-secondary)]/50"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] font-semibold text-[var(--tone-green)]">
                      {catLabel}
                    </span>
                    <span className="font-mono-num text-[10px] text-[var(--text-secondary)]">
                      {m.date}
                    </span>
                  </div>
                  <p className="mt-1.5 truncate text-sm font-semibold text-[var(--text-primary)]">
                    {m.title}
                  </p>
                  {m.groupName && (
                    <p className="truncate text-[11px] text-[var(--text-secondary)]">
                      {m.groupName}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-[var(--text-secondary)]">
                    {m.decisions.length > 0 && (
                      <span>{m.decisions.length} decisions</span>
                    )}
                    {m.actionItems.length > 0 && (
                      <span>
                        {doneActions}/{m.actionItems.length} actions
                      </span>
                    )}
                    {m.attendees.length > 0 && (
                      <span>{m.attendees.length} attendees</span>
                    )}
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Active Live Meeting Editor */}
          {activeMeeting && draft && (
            <section
              className={`min-w-0 space-y-4 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 sm:p-5 ${
                mobileShowEditor ? "block" : "hidden md:block"
              }`}
            >
              {/* Top Editor Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-muted)] pb-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await flushAutosave();
                      setMobileShowEditor(false);
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium md:hidden"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Meetings
                  </button>
                  <span className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                    {saveState === "saving"
                      ? "Saving..."
                      : saveState === "saved"
                      ? "Autosaved"
                      : "Live Notes"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await flushAutosave();
                      setExportOpen(true);
                    }}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Export PNG / PDF
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      toggleArchiveMeeting(
                        activeMeeting.id,
                        !activeMeeting.archived
                      ).catch(() => {})
                    }
                    aria-label={
                      activeMeeting.archived
                        ? "Restore meeting"
                        : "Archive meeting"
                    }
                    className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:border-amber-500/40 hover:text-[var(--tone-amber)]"
                  >
                    {activeMeeting.archived ? (
                      <ArchiveRestore className="h-4 w-4" />
                    ) : (
                      <Archive className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRequestDelete()}
                    aria-label={`Delete ${activeMeeting.title}`}
                    className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-secondary)] hover:border-rose-500/40 hover:text-[var(--tone-rose)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Quick Title + Category */}
              <div className="space-y-2.5">
                <input
                  type="text"
                  aria-label="Meeting title"
                  maxLength={160}
                  value={draft.title}
                  onChange={(e) =>
                    scheduleDraftChange((d) => ({ ...d, title: e.target.value }))
                  }
                  onBlur={() => void flushAutosave()}
                  placeholder="Meeting Title"
                  className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base font-bold outline-none focus:border-emerald-500"
                />

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="meeting-editor-category"
                      className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                    >
                      Category (saved to DB)
                    </label>
                    <MeetingCategorySelect
                      id="meeting-editor-category"
                      compact
                      value={draft.categoryId}
                      categories={meetingSettings.categories}
                      onChange={(categoryId) =>
                        scheduleDraftChange((d) => ({ ...d, categoryId }))
                      }
                      onAddCategory={addMeetingCategory}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="meeting-editor-group"
                      className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                    >
                      Group / Organization Label
                    </label>
                    <input
                      id="meeting-editor-group"
                      type="text"
                      maxLength={120}
                      value={draft.groupName}
                      onChange={(e) =>
                        scheduleDraftChange((d) => ({
                          ...d,
                          groupName: e.target.value,
                        }))
                      }
                      placeholder={activeCategoryMeta.groupPlaceholder}
                      className="min-h-[34px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* Mobile-friendly Editor Section Tabs */}
              <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-1">
                {(
                  [
                    { id: "minutes", label: "Minutes" },
                    {
                      id: "actions",
                      label: `Actions (${draft.actionItems.length})`,
                    },
                    { id: "details", label: "Details" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`min-h-[34px] rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                      subTab === t.id
                        ? "bg-[var(--bg-surface)] text-[var(--tone-green)] shadow-sm"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* TAB 1: Live Minutes & Agenda */}
              {subTab === "minutes" && (
                <div className="space-y-4">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor="meeting-agenda"
                        className="text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Agenda
                      </label>
                      {!draft.agenda.trim() && (
                        <button
                          type="button"
                          onClick={() =>
                            scheduleDraftChange((d) => ({
                              ...d,
                              agenda: activeCategoryMeta.agendaStarter,
                            }))
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--tone-sky)] hover:underline"
                        >
                          <Sparkles className="h-3 w-3" />
                          Insert template
                        </button>
                      )}
                    </div>
                    <textarea
                      id="meeting-agenda"
                      rows={3}
                      maxLength={4000}
                      value={draft.agenda}
                      onChange={(e) =>
                        scheduleDraftChange((d) => ({
                          ...d,
                          agenda: e.target.value,
                        }))
                      }
                      onBlur={() => void flushAutosave()}
                      placeholder="1. Opening notes..."
                      className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs leading-relaxed outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="meeting-minutes"
                        className="text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Discussion & Minutes of Meeting
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            scheduleDraftChange((d) => ({
                              ...d,
                              startTime: d.startTime || nowHHMM(),
                            }))
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-1 text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <Clock className="h-3 w-3 text-[var(--tone-sky)]" />
                          {draft.startTime
                            ? `Started ${draft.startTime}`
                            : "Stamp Start"}
                        </button>
                        {draft.startTime && !draft.endTime && (
                          <button
                            type="button"
                            onClick={() =>
                              scheduleDraftChange((d) => ({
                                ...d,
                                endTime: nowHHMM(),
                              }))
                            }
                            className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-1 text-[10px] font-medium text-[var(--tone-amber)]"
                          >
                            End Now
                          </button>
                        )}
                      </div>
                    </div>
                    <textarea
                      id="meeting-minutes"
                      rows={10}
                      maxLength={25000}
                      value={draft.minutes}
                      onChange={(e) =>
                        scheduleDraftChange((d) => ({
                          ...d,
                          minutes: e.target.value,
                        }))
                      }
                      onBlur={() => void flushAutosave()}
                      placeholder="Take live discussion notes here (supports bullets with '-' )..."
                      className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-3 text-sm leading-relaxed outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}

              {/* TAB 2: Key Decisions & Action Items (+ Push to Planner) */}
              {subTab === "actions" && (
                <div className="space-y-5">
                  {/* Key Decisions */}
                  <div className="space-y-2.5">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold">
                      <CheckCircle2 className="h-4 w-4 text-[var(--tone-green)]" />
                      Key Decisions ({draft.decisions.length})
                    </h3>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        aria-label="New decision"
                        maxLength={300}
                        value={decisionInput}
                        onChange={(e) => setDecisionInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addDecision();
                          }
                        }}
                        placeholder="Record an approved decision..."
                        className="min-h-[38px] min-w-0 flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs outline-none focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={addDecision}
                        className="min-h-[38px] shrink-0 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        Add
                      </button>
                    </div>
                    {draft.decisions.length > 0 && (
                      <div className="space-y-1.5">
                        {draft.decisions.map((dec, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs"
                          >
                            <span className="min-w-0 flex-1 font-medium text-[var(--text-primary)]">
                              {dec}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                scheduleDraftChange((d) => ({
                                  ...d,
                                  decisions: d.decisions.filter(
                                    (_, i) => i !== idx
                                  ),
                                }))
                              }
                              aria-label="Remove decision"
                              className="shrink-0 p-1 text-[var(--text-secondary)] hover:text-[var(--tone-rose)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Action Items */}
                  <div className="space-y-2.5 border-t border-[var(--border-muted)] pt-4">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold">
                      <ListChecks className="h-4 w-4 text-[var(--tone-sky)]" />
                      Action Items ({draft.actionItems.length})
                    </h3>

                    <div className="space-y-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3">
                      <input
                        type="text"
                        aria-label="New action item"
                        maxLength={300}
                        value={actionText}
                        onChange={(e) => setActionText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addActionItem();
                          }
                        }}
                        placeholder="Action item (e.g., Book youth hall by Friday)"
                        className="min-h-[38px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-xs outline-none focus:border-emerald-500"
                      />
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_150px_auto]">
                        <input
                          type="text"
                          aria-label="Action item owner"
                          maxLength={80}
                          value={actionAssignee}
                          onChange={(e) => setActionAssignee(e.target.value)}
                          placeholder="Owner (e.g., Alan)"
                          className="min-h-[36px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs outline-none"
                        />
                        <input
                          type="date"
                          aria-label="Action item due date"
                          value={actionDueDate}
                          onChange={(e) => setActionDueDate(e.target.value)}
                          className="min-h-[36px] rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-num text-xs outline-none"
                        />
                        <button
                          type="button"
                          onClick={addActionItem}
                          className="col-span-2 min-h-[36px] rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 sm:col-span-1"
                        >
                          Add Action
                        </button>
                      </div>
                    </div>

                    {draft.actionItems.length > 0 && (
                      <div className="space-y-2">
                        {draft.actionItems.map((item) => (
                          <div
                            key={item.id}
                            className="flex flex-col gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex min-w-0 items-start gap-2.5">
                              <input
                                type="checkbox"
                                checked={item.completed}
                                aria-label={`Mark "${item.text}" completed`}
                                onChange={(e) =>
                                  scheduleDraftChange((d) => ({
                                    ...d,
                                    actionItems: d.actionItems.map((a) =>
                                      a.id === item.id
                                        ? { ...a, completed: e.target.checked }
                                        : a
                                    ),
                                  }))
                                }
                                className="mt-0.5 h-4 w-4 shrink-0 rounded accent-emerald-600"
                              />
                              <div className="min-w-0">
                                <p
                                  className={`text-xs font-medium ${
                                    item.completed
                                      ? "line-through text-[var(--text-secondary)]"
                                      : "text-[var(--text-primary)]"
                                  }`}
                                >
                                  {item.text}
                                </p>
                                {(item.assignee || item.dueDate) && (
                                  <p className="mt-0.5 font-mono-num text-[10px] text-[var(--text-secondary)]">
                                    {item.assignee ? `@${item.assignee}` : ""}
                                    {item.assignee && item.dueDate ? " · " : ""}
                                    {item.dueDate ? `Due ${item.dueDate}` : ""}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center justify-end gap-1.5">
                              {item.linkedTaskId ? (
                                <span className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-[var(--tone-green)]">
                                  <Check className="h-3 w-3" />
                                  In Planner
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={pushingActionId === item.id}
                                  onClick={async () => {
                                    setPushingActionId(item.id);
                                    try {
                                      await flushAutosave();
                                      await pushMeetingActionItemToTask(
                                        activeMeeting.id,
                                        item.id
                                      );
                                    } finally {
                                      setPushingActionId(null);
                                    }
                                  }}
                                  className="min-h-[28px] rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-[10px] font-medium text-[var(--tone-sky)] hover:border-[var(--tone-sky)] disabled:opacity-60"
                                >
                                  {pushingActionId === item.id
                                    ? "Adding..."
                                    : "+ Push to Planner"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  scheduleDraftChange((d) => ({
                                    ...d,
                                    actionItems: d.actionItems.filter(
                                      (a) => a.id !== item.id
                                    ),
                                  }))
                                }
                                aria-label="Delete action item"
                                className="flex min-h-[28px] min-w-[28px] items-center justify-center rounded-lg p-1 text-[var(--text-secondary)] hover:text-[var(--tone-rose)]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: Schedule, Location, Attendees, Tags & Links */}
              {subTab === "details" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="meeting-date"
                        className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Date
                      </label>
                      <input
                        id="meeting-date"
                        type="date"
                        value={draft.date}
                        onChange={(e) =>
                          scheduleDraftChange((d) => ({
                            ...d,
                            date: e.target.value || todayKey,
                          }))
                        }
                        className="min-h-[38px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-xs outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="meeting-start"
                        className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Start Time
                      </label>
                      <input
                        id="meeting-start"
                        type="time"
                        value={draft.startTime}
                        onChange={(e) =>
                          scheduleDraftChange((d) => ({
                            ...d,
                            startTime: e.target.value,
                          }))
                        }
                        className="min-h-[38px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-xs outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="meeting-end"
                        className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        End Time
                      </label>
                      <input
                        id="meeting-end"
                        type="time"
                        value={draft.endTime}
                        onChange={(e) =>
                          scheduleDraftChange((d) => ({
                            ...d,
                            endTime: e.target.value,
                          }))
                        }
                        className="min-h-[38px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-xs outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="meeting-location"
                      className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Location / Link
                    </label>
                    <input
                      id="meeting-location"
                      type="text"
                      maxLength={140}
                      value={draft.location}
                      onChange={(e) =>
                        scheduleDraftChange((d) => ({
                          ...d,
                          location: e.target.value,
                        }))
                      }
                      placeholder={activeCategoryMeta.locationPlaceholder}
                      className="min-h-[38px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs outline-none focus:border-emerald-500"
                    />
                  </div>

                  {/* Attendees */}
                  <div className="space-y-2">
                    <label
                      htmlFor="meeting-attendee-input"
                      className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]"
                    >
                      <Users className="h-3.5 w-3.5" />
                      Attendees ({draft.attendees.length})
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="meeting-attendee-input"
                        type="text"
                        value={attendeeInput}
                        onChange={(e) => setAttendeeInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addAttendee();
                          }
                        }}
                        placeholder="Add names (comma separated)..."
                        className="min-h-[36px] min-w-0 flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={addAttendee}
                        className="min-h-[36px] shrink-0 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:border-emerald-500/40"
                      >
                        Add
                      </button>
                    </div>
                    {draft.attendees.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {draft.attendees.map((person) => (
                          <button
                            key={person}
                            type="button"
                            onClick={() =>
                              scheduleDraftChange((d) => ({
                                ...d,
                                attendees: d.attendees.filter(
                                  (p) => p !== person
                                ),
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] hover:border-rose-500/40"
                          >
                            <span>{person}</span>
                            <span aria-hidden="true">×</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Tags */}
                  <div className="space-y-2">
                    <label
                      htmlFor="meeting-tag-input"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Tags ({draft.tags.length})
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="meeting-tag-input"
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addTag();
                          }
                        }}
                        placeholder="e.g. sprint, worship, seminar"
                        className="min-h-[36px] min-w-0 flex-1 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={addTag}
                        className="min-h-[36px] shrink-0 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium hover:border-emerald-500/40"
                      >
                        Add
                      </button>
                    </div>
                    {draft.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {draft.tags.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() =>
                              scheduleDraftChange((d) => ({
                                ...d,
                                tags: d.tags.filter((x) => x !== t),
                              }))
                            }
                            className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-medium text-[var(--tone-sky)]"
                          >
                            #{t} ×
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Link Project / Goal */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="meeting-project"
                        className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Link Project (optional)
                      </label>
                      <select
                        id="meeting-project"
                        value={draft.projectId}
                        onChange={(e) =>
                          scheduleDraftChange((d) => ({
                            ...d,
                            projectId: e.target.value,
                          }))
                        }
                        className="min-h-[38px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs outline-none focus:border-emerald-500"
                      >
                        <option value="">No project linked</option>
                        {projects
                          .filter((p) => !p.archived)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="meeting-goal"
                        className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Link Goal (optional)
                      </label>
                      <select
                        id="meeting-goal"
                        value={draft.goalId}
                        onChange={(e) =>
                          scheduleDraftChange((d) => ({
                            ...d,
                            goalId: e.target.value,
                          }))
                        }
                        className="min-h-[38px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs outline-none focus:border-emerald-500"
                      >
                        <option value="">No goal linked</option>
                        {goals.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.title} ({g.year} {g.period})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* New Meeting Modal */}
      <ModalDialog
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        title="Start Meeting Note"
      >
        <form onSubmit={handleCreateMeeting} className="space-y-4">
          <div>
            <label
              htmlFor="new-meeting-title"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Meeting Title *
            </label>
            <input
              id="new-meeting-title"
              type="text"
              required
              autoFocus
              maxLength={160}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Sunday Youth Planning / Sprint Sync / Dept Review"
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label
              htmlFor="new-meeting-category"
              className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Category
            </label>
            <MeetingCategorySelect
              id="new-meeting-category"
              value={newCategoryId}
              categories={meetingSettings.categories}
              onChange={setNewCategoryId}
              onAddCategory={addMeetingCategory}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="new-meeting-group"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Group / Committee (optional)
              </label>
              <input
                id="new-meeting-group"
                type="text"
                maxLength={120}
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder={
                  getMeetingCategoryTemplate(newCategoryId).groupPlaceholder
                }
                className="min-h-[38px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label
                htmlFor="new-meeting-location"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Location (optional)
              </label>
              <input
                id="new-meeting-location"
                type="text"
                maxLength={140}
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                placeholder={
                  getMeetingCategoryTemplate(newCategoryId).locationPlaceholder
                }
                className="min-h-[38px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="new-meeting-date"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Date
              </label>
              <input
                id="new-meeting-date"
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value || todayKey)}
                className="min-h-[38px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-xs outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label
                htmlFor="new-meeting-time"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Start Time
              </label>
              <input
                id="new-meeting-time"
                type="time"
                value={newStartTime}
                onChange={(e) => setNewStartTime(e.target.value)}
                className="min-h-[38px] w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-xs outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={applyStarterTemplate}
              onChange={(e) => setApplyStarterTemplate(e.target.checked)}
              className="h-4 w-4 rounded accent-emerald-600"
            />
            <span>Pre-fill suggested MoM outline for this category</span>
          </label>

          <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:justify-end">
            <button
              type="button"
              onClick={() => setNewModalOpen(false)}
              className="min-h-[40px] rounded-xl border border-[var(--border-default)] px-4 py-2 text-xs font-medium hover:bg-[var(--bg-subtle)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="min-h-[40px] rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
            >
              {creating ? "Creating..." : "Create & Open"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Pick Synced Google Calendar Event */}
      <ModalDialog
        open={calendarPickerOpen}
        onClose={() => setCalendarPickerOpen(false)}
        title="Start Meeting from Google Calendar"
        maxWidthClass="max-w-lg"
      >
        {upcomingCalendarEvents.length === 0 ? (
          <p className="py-4 text-center text-xs text-[var(--text-secondary)]">
            No synced Google Calendar events in the -7d to +30d window. Connect
            or sync Google Calendar in Settings, or create a manual meeting.
          </p>
        ) : (
          <div className="max-h-[55vh] space-y-2 overflow-y-auto">
            {upcomingCalendarEvents.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => void handleCreateFromCalendarEvent(ev)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 text-left hover:border-emerald-500/50"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {ev.title}
                  </p>
                  <p className="mt-0.5 truncate font-mono-num text-[11px] text-[var(--text-secondary)]">
                    {formatDisplayDate(ev.startDate)} ·{" "}
                    {formatMeetingTimeRange(
                      extractTimeHHMM(ev.startDateTime),
                      extractTimeHHMM(ev.endDateTime)
                    ) || "All day"}
                    {ev.location ? ` · ${ev.location}` : ""}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-[var(--tone-green)]">
                  <Edit3 className="h-3 w-3" />
                  Take Notes
                </span>
              </button>
            ))}
          </div>
        )}
      </ModalDialog>

      {/* Delete Non-Empty Meeting Confirmation */}
      <ModalDialog
        open={deleteConfirmTarget !== null}
        onClose={() => setDeleteConfirmTarget(null)}
        title="Delete Meeting Note?"
        maxWidthClass="max-w-md"
      >
        {deleteConfirmTarget && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Are you sure you want to delete{" "}
              <strong className="text-[var(--text-primary)]">
                {deleteConfirmTarget.title}
              </strong>
              ? You can archive it instead to keep history, or delete it
              permanently (with Undo).
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmTarget(null)}
                className="min-h-[38px] rounded-xl border border-[var(--border-default)] px-3.5 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              {!deleteConfirmTarget.archived && (
                <button
                  type="button"
                  onClick={async () => {
                    await toggleArchiveMeeting(deleteConfirmTarget.id, true);
                    setDeleteConfirmTarget(null);
                  }}
                  className="min-h-[38px] rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-[var(--tone-amber)]"
                >
                  Archive Instead
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  const id = deleteConfirmTarget.id;
                  await deleteMeetingNote(id);
                  if (selectedId === id) setSelectedId(null);
                  setDeleteConfirmTarget(null);
                  setMobileShowEditor(false);
                }}
                className="min-h-[38px] rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Delete Meeting
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Export / Share MoM Modal (Exact App-UI PNG & PDF) */}
      <MeetingExportModal
        open={exportOpen}
        meeting={activeExportSnapshot}
        categoryName={
          activeExportSnapshot
            ? getMeetingCategoryName(
                activeExportSnapshot.categoryId,
                meetingSettings.categories
              )
            : "Meeting"
        }
        ownerDisplayName={profile.displayName || "Alan S"}
        ownerHandle={profile.handle || "@alansahai"}
        accentTheme={profile.heatmapTheme}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
}
