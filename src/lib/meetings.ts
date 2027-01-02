import {
  CURRENT_SCHEMA_VERSION,
  MeetingCategory,
  MeetingNote,
  MeetingSettings,
} from "@/types/tracker";
import { createNamedCategory } from "./categories";

export const DEFAULT_MEETING_CATEGORIES: MeetingCategory[] = [
  { id: "church", name: "Church" },
  { id: "college", name: "College" },
  { id: "office", name: "Office" },
  { id: "other", name: "Other" },
];

export function createDefaultMeetingSettings(
  nowIso: string = new Date().toISOString()
): MeetingSettings {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    categories: DEFAULT_MEETING_CATEGORIES.map((c) => ({ ...c })),
    updatedAt: nowIso,
  };
}

/**
 * Creates a clean, collision-free MeetingCategory or returns the existing match
 * when the category name already exists case-insensitively.
 */
export function createMeetingCategory(
  name: string,
  existingCategories: MeetingCategory[]
): { category: MeetingCategory; isDuplicate: boolean } | null {
  return createNamedCategory<MeetingCategory>(
    name,
    existingCategories,
    "group",
    () => ({})
  );
}

export function getMeetingCategoryName(
  categoryId: string,
  categories: MeetingCategory[]
): string {
  const match = categories.find((c) => c.id === categoryId);
  if (match) return match.name;
  const def = DEFAULT_MEETING_CATEGORIES.find((c) => c.id === categoryId);
  if (def) return def.name;
  return categoryId
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ") || "Meeting";
}

export interface MeetingTemplateMeta {
  groupPlaceholder: string;
  locationPlaceholder: string;
  agendaStarter: string;
  minutesStarter: string;
  badgeTone: "green" | "sky" | "amber" | "default";
}

export function getMeetingCategoryTemplate(
  categoryId: string
): MeetingTemplateMeta {
  switch (categoryId) {
    case "church":
      return {
        groupPlaceholder: "e.g., Youth Fellowship, Choir Committee",
        locationPlaceholder: "e.g., Fellowship Hall / Sanctuary",
        agendaStarter:
          "1. Opening prayer & scripture focus\n2. Upcoming service & ministry updates\n3. Volunteer schedule & action items",
        minutesStarter:
          "- Opening note & attendees\n- Ministry / event discussion:\n- Prayer / closing notes:",
        badgeTone: "amber",
      };
    case "college":
      return {
        groupPlaceholder: "e.g., Final Year Project Team, Dept Club",
        locationPlaceholder: "e.g., Seminar Hall / Lab 3",
        agendaStarter:
          "1. Attendance & review of last deliverables\n2. Topic / project technical discussion\n3. Deadlines & next submission plan",
        minutesStarter:
          "- Key discussion points:\n- Faculty / mentor feedback:\n- Agreed milestones:",
        badgeTone: "sky",
      };
    case "office":
      return {
        groupPlaceholder: "e.g., Engineering Sprint Sync, Client Review",
        locationPlaceholder: "e.g., Google Meet / Board Room",
        agendaStarter:
          "1. Status updates & blockers\n2. Architecture / product decisions\n3. Action owners & target dates",
        minutesStarter:
          "- Status summary:\n- Key technical/product points:\n- Risks / blockers:",
        badgeTone: "green",
      };
    default:
      return {
        groupPlaceholder: "e.g., Organizing Committee / Group",
        locationPlaceholder: "e.g., Online / Venue",
        agendaStarter:
          "1. Purpose & key topics\n2. Discussion notes\n3. Decisions & next steps",
        minutesStarter: "- Discussion summary:\n- Follow-ups:",
        badgeTone: "default",
      };
  }
}

export function isMeetingNoteEmpty(
  note: Pick<
    MeetingNote,
    | "groupName"
    | "location"
    | "attendees"
    | "agenda"
    | "minutes"
    | "decisions"
    | "actionItems"
    | "tags"
  >
): boolean {
  return (
    !note.groupName.trim() &&
    !note.location.trim() &&
    note.attendees.length === 0 &&
    !note.agenda.trim() &&
    !note.minutes.trim() &&
    note.decisions.length === 0 &&
    note.actionItems.length === 0 &&
    note.tags.length === 0
  );
}

export function formatMeetingTimeRange(
  startTime: string | null,
  endTime: string | null
): string {
  if (startTime && endTime) return `${startTime} – ${endTime}`;
  if (startTime) return startTime;
  if (endTime) return `Ends ${endTime}`;
  return "";
}

export function sortMeetingsNewestFirst(
  meetings: MeetingNote[]
): MeetingNote[] {
  return [...meetings].sort((a, b) => {
    const byDate = b.date.localeCompare(a.date);
    if (byDate !== 0) return byDate;
    const aTime = a.startTime || "00:00";
    const bTime = b.startTime || "00:00";
    const byTime = bTime.localeCompare(aTime);
    if (byTime !== 0) return byTime;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function filterMeetings(
  meetings: MeetingNote[],
  opts: {
    status?: "active" | "archived" | "all";
    categoryId?: string;
    query?: string;
    monthKey?: string;
  }
): MeetingNote[] {
  const status = opts.status ?? "active";
  const q = (opts.query || "").trim().toLowerCase();

  return sortMeetingsNewestFirst(
    meetings.filter((m) => {
      if (status === "active" && m.archived) return false;
      if (status === "archived" && !m.archived) return false;
      if (opts.categoryId && opts.categoryId !== "all" && m.categoryId !== opts.categoryId) {
        return false;
      }
      if (opts.monthKey && !m.date.startsWith(opts.monthKey)) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        m.title,
        m.groupName,
        m.location,
        m.agenda,
        m.minutes,
        ...m.attendees,
        ...m.decisions,
        ...m.actionItems.map((a) => `${a.text} ${a.assignee}`),
        ...m.tags,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    })
  );
}

export function formatMeetingAsMarkdown(
  meeting: MeetingNote,
  categoryName: string,
  ownerLabel: string
): string {
  const lines: string[] = [];
  const timeRange = formatMeetingTimeRange(meeting.startTime, meeting.endTime);

  lines.push(`# ${meeting.title}`);
  lines.push(
    `**Category:** ${categoryName}${
      meeting.groupName ? ` · ${meeting.groupName}` : ""
    }`
  );
  lines.push(
    `**Date:** ${meeting.date}${timeRange ? ` (${timeRange})` : ""}${
      meeting.location ? ` · **Location:** ${meeting.location}` : ""
    }`
  );
  if (meeting.attendees.length > 0) {
    lines.push(`**Attendees:** ${meeting.attendees.join(", ")}`);
  }
  lines.push("");

  if (meeting.agenda.trim()) {
    lines.push("## Agenda");
    lines.push(meeting.agenda.trim());
    lines.push("");
  }

  if (meeting.minutes.trim()) {
    lines.push("## Minutes of Meeting");
    lines.push(meeting.minutes.trim());
    lines.push("");
  }

  if (meeting.decisions.length > 0) {
    lines.push("## Key Decisions");
    for (const d of meeting.decisions) {
      lines.push(`- ${d}`);
    }
    lines.push("");
  }

  if (meeting.actionItems.length > 0) {
    lines.push("## Action Items");
    for (const item of meeting.actionItems) {
      const check = item.completed ? "[x]" : "[ ]";
      const meta = [
        item.assignee ? `@${item.assignee}` : "",
        item.dueDate ? `Due ${item.dueDate}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      lines.push(`- ${check} ${item.text}${meta ? ` (${meta})` : ""}`);
    }
    lines.push("");
  }

  lines.push(`_Prepared by ${ownerLabel}_`);
  return lines.join("\n").trim();
}
