import { describe, it, expect } from "vitest";
import { generateTasksIcs } from "@/lib/ics";
import { PlannerTask } from "@/types/tracker";

function makeTask(overrides: Partial<PlannerTask> = {}): PlannerTask {
  return {
    id: "t1",
    schemaVersion: 2,
    title: "Deploy release, verify",
    description: "Push tag; check health\nVerify analytics",
    priority: "high",
    tag: "Work",
    deadline: "2028-02-29",
    recurrence: "none",
    completed: false,
    completedAt: null,
    completedDate: null,
    createdAt: "2028-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("ICS calendar export", () => {
  it("exports all-day leap-day deadlines and excludes completed tasks by default", () => {
    const active = makeTask({
      id: "t-leap",
      deadline: "2028-02-29",
      recurrence: "weekdays",
    });
    const done = makeTask({
      id: "t-done",
      title: "Already Finished",
      completed: true,
    });

    const ics = generateTasksIcs([active, done], {
      now: new Date("2028-01-15T10:30:00Z"),
    });

    expect(ics).toContain("\r\n");
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("END:VCALENDAR");
    expect(ics).toContain("UID:t-leap@alan-personal-tracker");
    expect(ics).toContain("DTSTAMP:20280115T103000Z");
    expect(ics).toContain("DTSTART;VALUE=DATE:20280229");
    expect(ics).toContain("DTEND;VALUE=DATE:20280301");
    expect(ics).toContain("SUMMARY:Deploy release\\, verify");
    expect(ics).toContain("DESCRIPTION:Push tag\\; check health\\nVerify analytics");
    expect(ics).toContain("RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR");
    expect(ics).toContain("PRIORITY:1");
    expect(ics).not.toContain("Already Finished");
  });

  it("handles timed deadlines crossing midnight cleanly", () => {
    const timed = makeTask({
      id: "t-timed",
      title: "Late deployment window",
      deadline: "2027-12-31T23:45",
      priority: "medium",
    });

    const ics = generateTasksIcs([timed], {
      now: new Date("2027-12-01T00:00:00Z"),
    });

    expect(ics).toContain("DTSTART:20271231T234500");
    expect(ics).toContain("DTEND:20280101T001500");
    expect(ics).toContain("PRIORITY:5");
  });

  it("emits RFC 5545 VALARM alerts and project metadata for reminders", () => {
    const reminder = makeTask({
      id: "t-rem",
      title: "Submit patent filing",
      deadline: "2027-02-10T14:00",
      projectId: "p1",
      isReminder: true,
      reminderMinutesBefore: 30,
      tag: "Legal",
    });
    const atTime = makeTask({
      id: "t-rem-0",
      title: "Standup alarm",
      deadline: "2027-02-10T09:00",
      isReminder: true,
      reminderMinutesBefore: 0,
    });
    const dayBefore = makeTask({
      id: "t-rem-day",
      title: "Renew domain",
      deadline: "2027-02-20",
      isReminder: true,
      reminderMinutesBefore: 1440,
    });

    const ics = generateTasksIcs([reminder, atTime, dayBefore], {
      projectNamesById: { p1: "Tracker Patent" },
      now: new Date("2027-02-01T00:00:00Z"),
    });

    expect(ics).toContain("SUMMARY:Reminder: Submit patent filing");
    expect(ics).toContain("Project: Tracker Patent");
    expect(ics).toContain("CATEGORIES:Legal,Tracker Patent");
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics).toContain("ACTION:DISPLAY");
    expect(ics).toContain("TRIGGER:-PT30M");
    expect(ics).toContain("TRIGGER:PT0S");
    expect(ics).toContain("TRIGGER:-P1D");
    expect(ics).toContain("END:VALARM");
  });
});
