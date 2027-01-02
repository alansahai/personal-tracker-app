"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useTracker } from "@/context/TrackerContext";
import {
  AchievementType,
  AppTabId,
  ExpensePaymentMethod,
  HabitType,
  TaskPriority,
} from "@/types/tracker";
import { toLocalDateKey } from "@/lib/dates";
import { rupeesInputToPaise } from "@/lib/expenses";
import { deriveHabitLogStatus, isHabitDueOnDate } from "@/lib/scoring";
import { startFocusSession } from "./FocusTimerBanner";
import { ExpenseCategorySelect } from "./ExpenseCategorySelect";
import { MeetingCategorySelect } from "./MeetingCategorySelect";
import { getMeetingCategoryTemplate } from "@/lib/meetings";
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ClipboardList,
  Command,
  FolderGit2,
  LayoutDashboard,
  ListTodo,
  Plus,
  Search,
  Settings,
  SunMedium,
  Target,
  Timer,
  Wallet,
  X,
} from "lucide-react";

interface PaletteItem {
  id: string;
  group: "Quick Add" | "Navigate" | "Today's Habits" | "Focus Timer";
  label: string;
  hint?: string;
  Icon: React.ElementType;
  keywords: string;
  run: () => void | Promise<void>;
}

type PaletteMode =
  | "search"
  | "add-task"
  | "add-habit"
  | "add-project"
  | "add-meeting"
  | "add-expense"
  | "add-achievement";

export function CommandPalette({
  open,
  onOpen,
  onClose,
  onNavigate,
}: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onNavigate: (tab: AppTabId) => void;
}) {
  const {
    habits,
    logsByDate,
    tasks,
    projects,
    expenseSettings,
    addExpenseCategory,
    meetingSettings,
    addMeetingCategory,
    setHabitLogValue,
    incrementHabitLogValue,
    addTask,
    addHabit,
    addProject,
    addMeetingNote,
    addExpense,
    addAchievement,
  } = useTracker();

  const [mode, setMode] = useState<PaletteMode>("search");
  const [queryText, setQueryText] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Quick Add Task state
  const [taskTitle, setTaskTitle] = useState("");
  const [taskPriority, setTaskPriority] = useState<TaskPriority>("high");
  const [taskDeadline, setTaskDeadline] = useState(() =>
    toLocalDateKey(new Date())
  );
  const [taskTag, setTaskTag] = useState("Personal");
  const [taskProjectId, setTaskProjectId] = useState("");
  const [taskIsReminder, setTaskIsReminder] = useState(false);

  // Quick Add Project state
  const [projectName, setProjectName] = useState("");
  const [projectDeadline, setProjectDeadline] = useState("");

  // Quick Add Meeting state
  const [meetingTitle, setMeetingTitle] = useState("");
  const [meetingCategoryId, setMeetingCategoryId] = useState("office");
  const [meetingGroupName, setMeetingGroupName] = useState("");

  // Quick Add Expense state (never asks for card/account numbers)
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategoryId, setExpenseCategoryId] = useState("food");
  const [expenseMethod, setExpenseMethod] =
    useState<ExpensePaymentMethod>("upi");
  const [expenseNote, setExpenseNote] = useState("");
  const [expenseError, setExpenseError] = useState<string | null>(null);

  // Quick Add Achievement state (text + links only)
  const [achTitle, setAchTitle] = useState("");
  const [achType, setAchType] = useState<AchievementType>("certificate");
  const [achIssuer, setAchIssuer] = useState("");

  // Quick Add Habit state
  const [habitTitle, setHabitTitle] = useState("");
  const [habitType, setHabitType] = useState<HabitType>("boolean");
  const [habitMin, setHabitMin] = useState("1");
  const [habitUnit, setHabitUnit] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Global Ctrl/Cmd + K listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) {
          onClose();
        } else {
          onOpen();
        }
      } else if (e.key === "Escape" && open && !e.defaultPrevented) {
        e.preventDefault();
        if (mode !== "search") {
          setMode("search");
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, mode, onOpen, onClose]);

  useEffect(() => {
    if (
      !expenseSettings.categories.some((c) => c.id === expenseCategoryId) &&
      expenseSettings.categories[0]
    ) {
      setExpenseCategoryId(expenseSettings.categories[0].id);
    }
  }, [expenseSettings.categories, expenseCategoryId]);

  useEffect(() => {
    if (
      !meetingSettings.categories.some((c) => c.id === meetingCategoryId) &&
      meetingSettings.categories[0]
    ) {
      setMeetingCategoryId(meetingSettings.categories[0].id);
    }
  }, [meetingSettings.categories, meetingCategoryId]);

  // Reset modal state on open
  useEffect(() => {
    if (open) {
      setMode("search");
      setQueryText("");
      setActiveIdx(0);
      setTaskTitle("");
      setTaskDeadline(toLocalDateKey(new Date()));
      setTaskProjectId("");
      setTaskIsReminder(false);
      setProjectName("");
      setProjectDeadline("");
      setMeetingTitle("");
      setMeetingGroupName("");
      setExpenseAmount("");
      setExpenseMethod("upi");
      setExpenseNote("");
      setExpenseError(null);
      setAchTitle("");
      setAchType("certificate");
      setAchIssuer("");
      setHabitTitle("");
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const todayKey = toLocalDateKey(new Date());

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [
      {
        id: "quick-add-task",
        group: "Quick Add",
        label: "Quick Add Deadline / Task",
        hint: "New task",
        Icon: Plus,
        keywords: "add task deadline todo create new project",
        run: () => {
          setTaskTitle(queryText.trim());
          setTaskIsReminder(false);
          setMode("add-task");
        },
      },
      {
        id: "quick-add-reminder",
        group: "Quick Add",
        label: "Quick Add Reminder (.ics alarm)",
        hint: "New reminder",
        Icon: Bell,
        keywords: "add reminder alarm alert notification project",
        run: () => {
          setTaskTitle(queryText.trim());
          setTaskIsReminder(true);
          setMode("add-task");
        },
      },
      {
        id: "quick-add-project",
        group: "Quick Add",
        label: "Quick Add Project",
        hint: "New project",
        Icon: FolderGit2,
        keywords: "add project build log blocker milestone",
        run: () => {
          setProjectName(queryText.trim());
          setMode("add-project");
        },
      },
      {
        id: "quick-add-meeting",
        group: "Quick Add",
        label: "Start Meeting Note (MoM)",
        hint: "Church/College/Office",
        Icon: ClipboardList,
        keywords: "add meeting minutes mom church college office notes export pdf png",
        run: () => {
          setMeetingTitle(queryText.trim());
          setMeetingCategoryId(meetingSettings.categories[0]?.id || "office");
          setMode("add-meeting");
        },
      },
      {
        id: "quick-add-habit",
        group: "Quick Add",
        label: "Quick Add Habit",
        hint: "New habit",
        Icon: Plus,
        keywords: "add habit goal daily track create new",
        run: () => {
          setHabitTitle(queryText.trim());
          setMode("add-habit");
        },
      },
      {
        id: "quick-add-expense",
        group: "Quick Add",
        label: "Quick Add Expense (INR ₹)",
        hint: "Log spend",
        Icon: Wallet,
        keywords: "add expense spend inr paise upi cash card budget money",
        run: () => {
          setExpenseCategoryId(expenseSettings.categories[0]?.id || "food");
          setExpenseNote(queryText.trim());
          setExpenseAmount("");
          setExpenseError(null);
          setMode("add-expense");
        },
      },
      {
        id: "quick-add-achievement",
        group: "Quick Add",
        label: "Quick Add Achievement",
        hint: "Vault item",
        Icon: Award,
        keywords: "add achievement certificate patent hackathon event vault",
        run: () => {
          setAchTitle(queryText.trim());
          setAchIssuer("");
          setMode("add-achievement");
        },
      },
      {
        id: "nav-today",
        group: "Navigate",
        label: "Go to Today",
        hint: "Daily hub",
        Icon: SunMedium,
        keywords: "today home daily",
        run: () => {
          onNavigate("today");
          onClose();
        },
      },
      {
        id: "nav-dashboard",
        group: "Navigate",
        label: "Go to Portfolio & Heatmap",
        hint: "Dashboard",
        Icon: LayoutDashboard,
        keywords: "portfolio dashboard heatmap stats weekly review",
        run: () => {
          onNavigate("dashboard");
          onClose();
        },
      },
      {
        id: "nav-habits",
        group: "Navigate",
        label: "Go to Habits",
        hint: "Habits",
        Icon: CalendarCheck2,
        keywords: "habits log archive edit",
        run: () => {
          onNavigate("habits");
          onClose();
        },
      },
      {
        id: "nav-tasks",
        group: "Navigate",
        label: "Go to Task Planner",
        hint: "Planner",
        Icon: ListTodo,
        keywords: "tasks planner deadlines calendar ics",
        run: () => {
          onNavigate("tasks");
          onClose();
        },
      },
      {
        id: "nav-projects",
        group: "Navigate",
        label: "Go to Project Log",
        hint: "Projects",
        Icon: FolderGit2,
        keywords: "projects log progress notes blockers timeline",
        run: () => {
          onNavigate("projects");
          onClose();
        },
      },
      {
        id: "nav-meetings",
        group: "Navigate",
        label: "Go to Meeting Notes (MoM)",
        hint: "Meetings",
        Icon: ClipboardList,
        keywords: "meetings minutes mom church college office export pdf png",
        run: () => {
          onNavigate("meetings");
          onClose();
        },
      },
      {
        id: "nav-expenses",
        group: "Navigate",
        label: "Go to Expense Log (INR)",
        hint: "Expenses",
        Icon: Wallet,
        keywords: "expenses money spend budget inr upi charts csv",
        run: () => {
          onNavigate("expenses");
          onClose();
        },
      },
      {
        id: "nav-diary",
        group: "Navigate",
        label: "Open Diary & On This Day",
        hint: "Diary",
        Icon: BookOpen,
        keywords: "diary journal write reflection mood tags prompts memories",
        run: () => {
          onNavigate("diary");
          onClose();
        },
      },
      {
        id: "nav-vault",
        group: "Navigate",
        label: "Go to Achievement Vault",
        hint: "Vault",
        Icon: Award,
        keywords: "achievements certificates patents hackathons resume export",
        run: () => {
          onNavigate("vault");
          onClose();
        },
      },
      {
        id: "nav-goals",
        group: "Navigate",
        label: "Go to Goals & Milestones",
        hint: "Goals",
        Icon: Target,
        keywords: "goals milestones quarterly annual okr",
        run: () => {
          onNavigate("goals");
          onClose();
        },
      },
      {
        id: "nav-settings",
        group: "Navigate",
        label: "Go to Settings & Backup",
        hint: "Settings",
        Icon: Settings,
        keywords: "settings backup export theme pwa install",
        run: () => {
          onNavigate("settings");
          onClose();
        },
      },
    ];

    const todayEntries = logsByDate[todayKey] || {};
    for (const h of habits) {
      if (h.archived || !isHabitDueOnDate(h, todayKey, logsByDate)) continue;
      const log = todayEntries[h.id];
      const done = Boolean(log && deriveHabitLogStatus(log).completed);
      list.push({
        id: `habit-log-${h.id}`,
        group: "Today's Habits",
        label:
          h.type === "boolean"
            ? `${done ? "Uncheck" : "Complete"}: ${h.title}`
            : `+1 ${h.unit || "unit"}: ${h.title} (${log?.value ?? 0}/${h.minTarget})`,
        hint: done ? "Done" : "Log today",
        Icon: CheckCircle2,
        keywords: `habit log toggle today ${h.title}`,
        run: async () => {
          if (h.type === "boolean") {
            await setHabitLogValue(todayKey, h, done ? 0 : 1);
          } else {
            await incrementHabitLogValue(todayKey, h, 1);
          }
          onClose();
        },
      });

      if (h.type === "duration") {
        list.push({
          id: `focus-habit-${h.id}`,
          group: "Focus Timer",
          label: `Start ${h.minTarget}m Focus: ${h.title}`,
          hint: "Focus timer",
          Icon: Timer,
          keywords: `focus timer pomodoro minutes ${h.title}`,
          run: () => {
            startFocusSession({
              targetType: "habit",
              targetId: h.id,
              targetTitle: h.title,
              targetDateKey: todayKey,
              minutes: Math.max(1, h.minTarget),
            });
            onClose();
          },
        });
      }
    }

    for (const t of tasks.filter((x) => !x.completed).slice(0, 6)) {
      list.push({
        id: `focus-task-${t.id}`,
        group: "Focus Timer",
        label: `Focus 25m on "${t.title}"`,
        hint: "Task timer",
        Icon: Timer,
        keywords: `focus timer task ${t.title} ${t.tag}`,
        run: () => {
          startFocusSession({
            targetType: "task",
            targetId: t.id,
            targetTitle: t.title,
            targetDateKey: todayKey,
            minutes: 25,
          });
          onClose();
        },
      });
    }

    return list;
  }, [
    habits,
    logsByDate,
    tasks,
    expenseSettings.categories,
    meetingSettings.categories,
    todayKey,
    queryText,
    onNavigate,
    onClose,
    setHabitLogValue,
    incrementHabitLogValue,
  ]);

  const filteredItems = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [items, queryText]);

  useEffect(() => {
    setActiveIdx(0);
  }, [queryText, filteredItems.length]);

  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setActiveIdx((prev) => (prev + 1) % filteredItems.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setActiveIdx(
          (prev) => (prev - 1 + filteredItems.length) % filteredItems.length
        );
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filteredItems[activeIdx];
      if (target) {
        target.run();
      }
    }
  };

  const handleQuickAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = taskTitle.trim();
    if (!clean) return;
    setSubmitting(true);
    try {
      await addTask({
        title: clean,
        description: "",
        priority: taskPriority,
        tag: taskTag.trim() || "Personal",
        deadline: taskDeadline || todayKey,
        projectId: taskProjectId || null,
        isReminder: taskIsReminder,
        reminderMinutesBefore: taskIsReminder ? 30 : null,
        recurrence: "none",
        snoozedUntil: null,
        subtasks: [],
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = projectName.trim();
    if (!clean) return;
    setSubmitting(true);
    try {
      await addProject({
        name: clean,
        description: "",
        status: "active",
        startDate: todayKey,
        deadline: projectDeadline || null,
        links: [],
      });
      onNavigate("projects");
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAddMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = meetingTitle.trim();
    if (!clean) return;
    setSubmitting(true);
    try {
      const catId =
        meetingCategoryId || meetingSettings.categories[0]?.id || "other";
      const tpl = getMeetingCategoryTemplate(catId);
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes()
      ).padStart(2, "0")}`;
      await addMeetingNote({
        title: clean,
        categoryId: catId,
        groupName: meetingGroupName.trim(),
        date: todayKey,
        startTime: hhmm,
        endTime: null,
        location: "",
        attendees: [],
        agenda: tpl.agendaStarter,
        minutes: tpl.minutesStarter,
        decisions: [],
        actionItems: [],
        tags: [],
        projectId: null,
        goalId: null,
        calendarEventId: null,
      });
      onNavigate("meetings");
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const paise = rupeesInputToPaise(expenseAmount);
    if (paise === null) {
      setExpenseError("Enter valid INR amount (e.g. 120 or 49.50).");
      return;
    }
    setExpenseError(null);
    setSubmitting(true);
    try {
      await addExpense({
        amountPaise: paise,
        categoryId:
          expenseCategoryId || expenseSettings.categories[0]?.id || "other",
        paymentMethod: expenseMethod,
        date: todayKey,
        note: expenseNote.trim(),
        recurringTemplateId: null,
        occurrenceKey: null,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAddHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = habitTitle.trim();
    if (!clean) return;
    const min = Math.max(1, Number(habitMin) || 1);
    setSubmitting(true);
    try {
      await addHabit({
        title: clean,
        description: "",
        type: habitType,
        unit:
          habitType === "boolean"
            ? ""
            : habitUnit.trim() || (habitType === "duration" ? "min" : "units"),
        minTarget: habitType === "boolean" ? 1 : min,
        stretchTarget: habitType === "boolean" ? 1 : Math.max(min, min * 2),
        startDate: todayKey,
        schedule: { kind: "daily" },
        pinned: true,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAddAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = achTitle.trim();
    if (!clean) return;
    setSubmitting(true);
    try {
      await addAchievement({
        title: clean,
        type: achType,
        date: todayKey,
        issuer: achIssuer.trim(),
        description: "",
        tags: [],
        links: [],
      });
      onNavigate("vault");
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-3 pt-8 backdrop-blur-sm sm:pt-24"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette and quick add"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[85dvh] overflow-y-auto rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Top Header / Search Input */}
        <div className="flex items-center gap-2 border-b border-[var(--border-default)] px-3.5 py-2.5">
          {mode === "search" ? (
            <>
              <Search className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
              <input
                ref={inputRef}
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Type a command, habit, or jump to view..."
                aria-label="Search commands and quick actions"
                className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
              />
            </>
          ) : (
            <div className="flex w-full items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Command className="h-4 w-4 text-[var(--tone-green)]" />
                {mode === "add-task"
                  ? taskIsReminder
                    ? "Quick Add Reminder"
                    : "Quick Add Task"
                  : mode === "add-project"
                  ? "Quick Add Project"
                  : mode === "add-meeting"
                  ? "Start Meeting Note (MoM)"
                  : mode === "add-expense"
                  ? "Quick Add Expense (INR)"
                  : mode === "add-achievement"
                  ? "Quick Add Achievement"
                  : "Quick Add Daily Habit"}
              </span>
              <button
                type="button"
                onClick={() => setMode("search")}
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Back to search
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === "search" && (
          <div className="max-h-80 overflow-y-auto p-2">
            {filteredItems.length === 0 ? (
              <div className="space-y-3 p-4 text-center text-xs text-[var(--text-secondary)]">
                <p>No matching command for &ldquo;{queryText}&rdquo;.</p>
                <div className="flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTaskTitle(queryText.trim());
                      setMode("add-task");
                    }}
                    className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                  >
                    + Add Task &ldquo;{queryText.trim()}&rdquo;
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHabitTitle(queryText.trim());
                      setMode("add-habit");
                    }}
                    className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                  >
                    + Add Habit &ldquo;{queryText.trim()}&rdquo;
                  </button>
                </div>
              </div>
            ) : (
              <ul role="listbox" aria-label="Command options" className="space-y-1">
                {filteredItems.map((item, idx) => {
                  const active = idx === activeIdx;
                  const Icon = item.Icon;
                  return (
                    <li
                      key={item.id}
                      role="option"
                      aria-selected={active}
                    >
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => item.run()}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
                          active
                            ? "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              active
                                ? "text-[var(--tone-green)]"
                                : "text-[var(--text-secondary)]"
                            }`}
                          />
                          <div className="min-w-0">
                            <span className="block truncate font-medium text-[var(--text-primary)]">
                              {item.label}
                            </span>
                            <span className="text-[10px] text-[var(--text-secondary)]">
                              {item.group}
                            </span>
                          </div>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-[var(--text-secondary)]">
                          {item.hint}
                          <ArrowRight className="h-3 w-3" />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {mode === "add-task" && (
          <form onSubmit={handleQuickAddTask} className="space-y-3 p-4">
            <div>
              <label
                htmlFor="qa-task-title"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Task Title *
              </label>
              <input
                id="qa-task-title"
                type="text"
                autoFocus
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="e.g. Deploy portfolio update"
                className="mt-1 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="qa-task-priority"
                  className="block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Priority
                </label>
                <select
                  id="qa-task-priority"
                  value={taskPriority}
                  onChange={(e) =>
                    setTaskPriority(e.target.value as TaskPriority)
                  }
                  className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="qa-task-deadline"
                  className="block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Deadline
                </label>
                <input
                  id="qa-task-deadline"
                  type="date"
                  value={taskDeadline}
                  onChange={(e) => setTaskDeadline(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono-num text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label
                  htmlFor="qa-task-tag"
                  className="block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Tag
                </label>
                <input
                  id="qa-task-tag"
                  type="text"
                  value={taskTag}
                  onChange={(e) => setTaskTag(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="qa-task-project"
                  className="block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Project (optional)
                </label>
                <select
                  id="qa-task-project"
                  value={taskProjectId}
                  onChange={(e) => setTaskProjectId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="">Personal only</option>
                  {projects
                    .filter((p) => !p.archived)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </div>
              <label className="mt-5 flex cursor-pointer items-center gap-2 text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={taskIsReminder}
                  onChange={(e) => setTaskIsReminder(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
                Reminder (.ics alarm)
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMode("search")}
                className="rounded-xl border border-[var(--border-default)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? "Adding..." : "Add Task"}
              </button>
            </div>
          </form>
        )}

        {mode === "add-project" && (
          <form onSubmit={handleQuickAddProject} className="space-y-3 p-4">
            <div>
              <label
                htmlFor="qa-proj-name"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Project Name *
              </label>
              <input
                id="qa-proj-name"
                type="text"
                autoFocus
                required
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g. Tracker v2 Ship"
                className="mt-1 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor="qa-proj-deadline"
                className="block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Target Deadline (optional)
              </label>
              <input
                id="qa-proj-deadline"
                type="date"
                value={projectDeadline}
                onChange={(e) => setProjectDeadline(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono-num text-xs text-[var(--text-primary)]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMode("search")}
                className="rounded-xl border border-[var(--border-default)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? "Adding..." : "Create Project"}
              </button>
            </div>
          </form>
        )}

        {mode === "add-expense" && (
          <form onSubmit={handleQuickAddExpense} className="space-y-3 p-4">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="qa-exp-amt"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Amount (INR ₹) *
                </label>
                <input
                  id="qa-exp-amt"
                  type="text"
                  inputMode="decimal"
                  autoFocus
                  required
                  value={expenseAmount}
                  onChange={(e) => setExpenseAmount(e.target.value)}
                  placeholder="e.g. 250 or 99.50"
                  className="mt-1 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-num text-sm text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label
                  htmlFor="qa-exp-cat"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Category
                </label>
                <ExpenseCategorySelect
                  id="qa-exp-cat"
                  value={expenseCategoryId}
                  categories={expenseSettings.categories}
                  onChange={setExpenseCategoryId}
                  onAddCategory={(name) => addExpenseCategory(name)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="qa-exp-pm"
                  className="block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Method
                </label>
                <select
                  id="qa-exp-pm"
                  value={expenseMethod}
                  onChange={(e) =>
                    setExpenseMethod(e.target.value as ExpensePaymentMethod)
                  }
                  className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="qa-exp-note"
                  className="block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Note
                </label>
                <input
                  id="qa-exp-note"
                  type="text"
                  maxLength={300}
                  value={expenseNote}
                  onChange={(e) => setExpenseNote(e.target.value)}
                  placeholder="Optional note"
                  className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            {expenseError && (
              <p className="text-xs text-[var(--tone-rose)]">{expenseError}</p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMode("search")}
                className="rounded-xl border border-[var(--border-default)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? "Adding..." : "Log Spend"}
              </button>
            </div>
          </form>
        )}

        {mode === "add-meeting" && (
          <form onSubmit={handleQuickAddMeeting} className="space-y-3 p-4">
            <div>
              <label
                htmlFor="qa-meeting-title"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Meeting Title *
              </label>
              <input
                id="qa-meeting-title"
                type="text"
                autoFocus
                required
                value={meetingTitle}
                onChange={(e) => setMeetingTitle(e.target.value)}
                placeholder="e.g. Sunday Youth Team Sync"
                className="mt-1 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="qa-meeting-category"
                  className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Category
                </label>
                <MeetingCategorySelect
                  id="qa-meeting-category"
                  compact
                  value={meetingCategoryId}
                  categories={meetingSettings.categories}
                  onChange={setMeetingCategoryId}
                  onAddCategory={addMeetingCategory}
                />
              </div>
              <div>
                <label
                  htmlFor="qa-meeting-group"
                  className="block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Group / Team (optional)
                </label>
                <input
                  id="qa-meeting-group"
                  type="text"
                  value={meetingGroupName}
                  onChange={(e) => setMeetingGroupName(e.target.value)}
                  placeholder="e.g. Youth Choir, CS Dept"
                  className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMode("search")}
                className="rounded-xl border border-[var(--border-default)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? "Creating..." : "Open Meeting"}
              </button>
            </div>
          </form>
        )}

        {mode === "add-achievement" && (
          <form onSubmit={handleQuickAddAchievement} className="space-y-3 p-4">
            <div>
              <label
                htmlFor="qa-ach-title"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Achievement Title *
              </label>
              <input
                id="qa-ach-title"
                type="text"
                autoFocus
                required
                value={achTitle}
                onChange={(e) => setAchTitle(e.target.value)}
                placeholder="e.g. AWS Certified Developer"
                className="mt-1 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="qa-ach-type"
                  className="block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Type
                </label>
                <select
                  id="qa-ach-type"
                  value={achType}
                  onChange={(e) =>
                    setAchType(e.target.value as AchievementType)
                  }
                  className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="certificate">Certificate</option>
                  <option value="patent">Patent</option>
                  <option value="hackathon">Hackathon</option>
                  <option value="event">Event</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="qa-ach-issuer"
                  className="block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Issuer / Organizer
                </label>
                <input
                  id="qa-ach-issuer"
                  type="text"
                  value={achIssuer}
                  onChange={(e) => setAchIssuer(e.target.value)}
                  placeholder="Optional issuer"
                  className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMode("search")}
                className="rounded-xl border border-[var(--border-default)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? "Adding..." : "Save to Vault"}
              </button>
            </div>
          </form>
        )}

        {mode === "add-habit" && (
          <form onSubmit={handleQuickAddHabit} className="space-y-3 p-4">
            <div>
              <label
                htmlFor="qa-habit-title"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Habit Name *
              </label>
              <input
                id="qa-habit-title"
                type="text"
                autoFocus
                required
                value={habitTitle}
                onChange={(e) => setHabitTitle(e.target.value)}
                placeholder="e.g. Read 5 pages"
                className="mt-1 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="qa-habit-type"
                  className="block text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  Type
                </label>
                <select
                  id="qa-habit-type"
                  value={habitType}
                  onChange={(e) => setHabitType(e.target.value as HabitType)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="boolean">Yes / No</option>
                  <option value="count">Count</option>
                  <option value="duration">Minutes</option>
                </select>
              </div>
              {habitType !== "boolean" && (
                <>
                  <div>
                    <label
                      htmlFor="qa-habit-min"
                      className="block text-[11px] font-medium text-[var(--text-secondary)]"
                    >
                      Min Target
                    </label>
                    <input
                      id="qa-habit-min"
                      type="number"
                      min={1}
                      value={habitMin}
                      onChange={(e) => setHabitMin(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono-num text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="qa-habit-unit"
                      className="block text-[11px] font-medium text-[var(--text-secondary)]"
                    >
                      Unit
                    </label>
                    <input
                      id="qa-habit-unit"
                      type="text"
                      value={habitUnit}
                      onChange={(e) => setHabitUnit(e.target.value)}
                      placeholder={habitType === "duration" ? "min" : "pages"}
                      className="mt-1 w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMode("search")}
                className="rounded-xl border border-[var(--border-default)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                <Check className="h-3.5 w-3.5" />
                {submitting ? "Adding..." : "Add Habit"}
              </button>
            </div>
          </form>
        )}

        <div className="flex items-center justify-between border-t border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-[10px] text-[var(--text-secondary)]">
          <span>↑↓ Navigate · ↵ Select · Esc Close</span>
          <span className="font-mono-num">Ctrl/Cmd + K</span>
        </div>
      </div>
    </div>
  );
}
