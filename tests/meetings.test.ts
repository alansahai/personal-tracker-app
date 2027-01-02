import { describe, expect, it } from "vitest";
import {
  DEFAULT_MEETING_CATEGORIES,
  createDefaultMeetingSettings,
  createMeetingCategory,
  filterMeetings,
  formatMeetingAsMarkdown,
  isMeetingNoteEmpty,
} from "@/lib/meetings";
import {
  buildPdfFromJpegPages,
  resolveExportPalette,
  sanitizeFilenamePart,
  wrapTextLines,
} from "@/lib/meetingExport";
import { MeetingNote } from "@/types/tracker";

const SAMPLE_MEETING: MeetingNote = {
  id: "m1",
  schemaVersion: 2,
  title: "Youth Fellowship Planning",
  categoryId: "church",
  groupName: "Youth Ministry",
  date: "2027-01-02",
  startTime: "18:30",
  endTime: "19:30",
  location: "Fellowship Hall",
  attendees: ["Alan", "Samuel", "Grace"],
  agenda: "1. Choir schedule\n2. Outreach transport",
  minutes: "- Finalized Sunday song list\n- Assigned sound check team",
  decisions: ["Hold rehearsal Saturday at 5:00 PM"],
  actionItems: [
    {
      id: "a1",
      text: "Share worship sheet PDF in group",
      assignee: "Alan",
      dueDate: "2027-01-04",
      completed: false,
      linkedTaskId: null,
    },
  ],
  tags: ["youth", "choir"],
  projectId: null,
  goalId: null,
  calendarEventId: null,
  archived: false,
  archivedAt: null,
  createdAt: "2027-01-02T13:00:00.000Z",
  updatedAt: "2027-01-02T13:30:00.000Z",
};

describe("Meeting Notes domain, custom categories & App-UI PDF binary export", () => {
  it("provides Church/College/Office/Other presets and creates collision-free persistent categories", () => {
    const defaults = createDefaultMeetingSettings("2027-01-02T00:00:00.000Z");
    expect(defaults.categories.map((c) => c.id)).toEqual([
      "church",
      "college",
      "office",
      "other",
    ]);

    const dup = createMeetingCategory("  CHURCH ", defaults.categories);
    expect(dup?.isDuplicate).toBe(true);
    expect(dup?.category.id).toBe("church");

    const custom1 = createMeetingCategory("Youth Choir", defaults.categories);
    expect(custom1?.isDuplicate).toBe(false);
    expect(custom1?.category).toEqual({
      id: "youth-choir",
      name: "Youth Choir",
    });

    const custom2 = createMeetingCategory("Youth Choir!", [
      ...defaults.categories,
      custom1!.category,
    ]);
    expect(custom2?.category.id).toBe("youth-choir-2");
    expect(DEFAULT_MEETING_CATEGORIES).toHaveLength(4);
  });

  it("filters meetings accurately, detects empty drafts, and formats Markdown", () => {
    const archivedMeeting: MeetingNote = {
      ...SAMPLE_MEETING,
      id: "m2",
      title: "Dept Lab Review",
      categoryId: "college",
      archived: true,
      archivedAt: "2027-01-02",
    };

    expect(
      filterMeetings([SAMPLE_MEETING, archivedMeeting], {
        status: "active",
        categoryId: "church",
        query: "sunday song",
      })
    ).toHaveLength(1);

    expect(
      filterMeetings([SAMPLE_MEETING, archivedMeeting], {
        status: "archived",
      }).map((m) => m.id)
    ).toEqual(["m2"]);

    expect(
      isMeetingNoteEmpty({
        groupName: "",
        location: "",
        attendees: [],
        agenda: "  ",
        minutes: "",
        decisions: [],
        actionItems: [],
        tags: [],
      })
    ).toBe(true);
    expect(isMeetingNoteEmpty(SAMPLE_MEETING)).toBe(false);

    const md = formatMeetingAsMarkdown(SAMPLE_MEETING, "Church", "Alan S");
    expect(md).toContain("# Youth Fellowship Planning");
    expect(md).toContain("**Category:** Church · Youth Ministry");
    expect(md).toContain("Hold rehearsal Saturday at 5:00 PM");
    expect(md).toContain("- [ ] Share worship sheet PDF in group (@Alan · Due 2027-01-04)");
  });

  it("wraps long text deterministically and resolves dark/light App-UI palettes", () => {
    const monoMeasure = (s: string) => s.length * 8;
    const wrapped = wrapTextLines(
      monoMeasure,
      "Approved final venue layout and volunteer roster for Sunday program.",
      180
    );
    expect(wrapped.length).toBeGreaterThan(2);
    expect(wrapped.every((ln) => monoMeasure(ln) <= 180)).toBe(true);

    const darkGreen = resolveExportPalette("dark", "github-green");
    const lightBlue = resolveExportPalette("light", "ocean-blue");
    expect(darkGreen.canvasBg).toBe("#0d1117");
    expect(darkGreen.surfaceBg).toBe("#161b22");
    expect(lightBlue.canvasBg).toBe("#f6f8fa");
    expect(lightBlue.accent).toBe("#0969da");
    expect(sanitizeFilenamePart("Church Youth Sync!")).toBe("church-youth-sync");
  });

  it("builds a valid multi-page PDF 1.4 binary with JPEG streams and valid xref offsets", () => {
    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
    const pdfBytes = buildPdfFromJpegPages([
      { bytes: fakeJpeg, widthPx: 1152, heightPx: 1628 },
      { bytes: fakeJpeg, widthPx: 1152, heightPx: 1628 },
    ]);
    const text = new TextDecoder("latin1").decode(pdfBytes);

    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text).toContain("/Type /Pages /Count 2 /Kids [3 0 R 6 0 R]");
    expect(text).toContain("/Filter /DCTDecode");
    expect(text).toContain("xref\n0 9\n");
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);

    // Every object referenced in xref must point cleanly to its exact object start
    const matchXref = /xref\n0 9\n([\s\S]*?)trailer/.exec(text);
    expect(matchXref).not.toBeNull();
    const entries = matchXref![1].trim().split("\n");
    expect(entries).toHaveLength(9);
    for (let id = 1; id <= 8; id++) {
      const offset = Number(entries[id].slice(0, 10));
      expect(text.slice(offset, offset + `${id} 0 obj`.length)).toBe(
        `${id} 0 obj`
      );
    }
  });
});
