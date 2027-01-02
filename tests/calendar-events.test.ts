import { describe, expect, it } from "vitest";
import {
  buildCalendarEventDocId,
  formatCalendarEventTimeRange,
  getCalendarEventsForDate,
  getCalendarEventsInMonth,
  getUpcomingCalendarEvents,
  isHolidayGoogleCalendar,
  normalizeGoogleCalendarEvent,
} from "@/lib/calendar-events";

describe("Google Calendar event & birthday normalization", () => {
  it("converts exclusive all-day end dates into inclusive YYYY-MM-DD bounds and detects birthdays", () => {
    const bday = normalizeGoogleCalendarEvent(
      {
        id: "bday_2027_alex",
        summary: "Alex Birthday",
        eventType: "birthday",
        start: { date: "2027-01-15" },
        end: { date: "2027-01-16" },
        htmlLink: "https://calendar.google.com/event?eid=123",
      },
      "#contacts@group.v.calendar.google.com",
      "Birthdays",
      "Asia/Kolkata",
      "2027-01-01T00:00:00Z"
    );

    expect(bday).not.toBeNull();
    expect(bday?.isBirthday).toBe(true);
    expect(bday?.allDay).toBe(true);
    expect(bday?.startDate).toBe("2027-01-15");
    expect(bday?.endDate).toBe("2027-01-15"); // Exclusive Jan 16 becomes inclusive Jan 15
    expect(bday?.id).toBe(
      buildCalendarEventDocId("#contacts@group.v.calendar.google.com", "bday_2027_alex")
    );
    expect(bday?.id).not.toContain("/");
    expect(bday?.id).not.toContain("#");
    expect(formatCalendarEventTimeRange(bday!)).toBe("Birthday · All day");
  });

  it("normalizes timed IST events across midnight boundaries cleanly and ignores cancelled items", () => {
    const lateEvening = normalizeGoogleCalendarEvent(
      {
        id: "ev_standup_night",
        summary: "Release Window",
        status: "confirmed",
        start: { dateTime: "2027-01-05T22:00:00+05:30", timeZone: "Asia/Kolkata" },
        end: { dateTime: "2027-01-06T00:00:00+05:30", timeZone: "Asia/Kolkata" },
        location: "Meet",
      },
      "primary",
      "Alan Primary",
      "Asia/Kolkata"
    );

    expect(lateEvening).not.toBeNull();
    expect(lateEvening?.allDay).toBe(false);
    expect(lateEvening?.isBirthday).toBe(false);
    expect(lateEvening?.startDate).toBe("2027-01-05");
    // Ending at exact midnight should stay on Jan 5 instead of bleeding into Jan 6
    expect(lateEvening?.endDate).toBe("2027-01-05");

    const cancelled = normalizeGoogleCalendarEvent(
      {
        id: "ev_cancelled",
        status: "cancelled",
        start: { date: "2027-01-05" },
        end: { date: "2027-01-06" },
      },
      "primary",
      "Alan Primary"
    );
    expect(cancelled).toBeNull();

    // Unsafe javascript: links rejected
    const unsafe = normalizeGoogleCalendarEvent(
      {
        id: "ev_xss",
        summary: "Check",
        htmlLink: "javascript:alert(1)",
        start: { date: "2027-01-05" },
        end: { date: "2027-01-06" },
      },
      "primary",
      "Alan Primary"
    );
    expect(unsafe?.htmlLink).toBeNull();
  });

  it("filters events by date and sorts birthdays first, then all-day, then chronological timed events", () => {
    const timedAfternoon = normalizeGoogleCalendarEvent(
      {
        id: "ev_afternoon",
        summary: "Design Review",
        start: { dateTime: "2027-01-10T15:00:00+05:30" },
        end: { dateTime: "2027-01-10T16:00:00+05:30" },
      },
      "primary",
      "Primary"
    )!;
    const timedMorning = normalizeGoogleCalendarEvent(
      {
        id: "ev_morning",
        summary: "Standup",
        start: { dateTime: "2027-01-10T09:30:00+05:30" },
        end: { dateTime: "2027-01-10T10:00:00+05:30" },
      },
      "primary",
      "Primary"
    )!;
    const bday = normalizeGoogleCalendarEvent(
      {
        id: "ev_bday",
        summary: "Sam's Birthday",
        start: { date: "2027-01-10" },
        end: { date: "2027-01-11" },
      },
      "#contacts@group.v.calendar.google.com",
      "Birthdays"
    )!;
    const multiDay = normalizeGoogleCalendarEvent(
      {
        id: "ev_trip",
        summary: "Hackathon",
        start: { date: "2027-01-09" },
        end: { date: "2027-01-12" }, // Inclusive Jan 9..11
      },
      "primary",
      "Primary"
    )!;

    const jan10 = getCalendarEventsForDate(
      [timedAfternoon, timedMorning, multiDay, bday],
      "2027-01-10"
    );
    expect(jan10.map((e) => e.id)).toEqual([
      bday.id,
      multiDay.id,
      timedMorning.id,
      timedAfternoon.id,
    ]);

    const upcoming = getUpcomingCalendarEvents(
      [timedAfternoon, timedMorning, multiDay, bday],
      "2027-01-11",
      7
    );
    // Multi-day event ending on Jan 11 is still active on Jan 11; single-day Jan 10 events excluded
    expect(upcoming.map((e) => e.id)).toEqual([multiDay.id]);
  });

  it("detects festival/holiday calendars, formats labels cleanly, and filters arbitrary months", () => {
    expect(
      isHolidayGoogleCalendar(
        "en.indian#holiday@group.v.calendar.google.com",
        "Holidays in India"
      )
    ).toBe(true);

    const pongal = normalizeGoogleCalendarEvent(
      {
        id: "hol_pongal",
        summary: "Pongal / Makar Sankranti",
        start: { date: "2027-01-14" },
        end: { date: "2027-01-15" },
      },
      "en.indian#holiday@group.v.calendar.google.com",
      "Holidays in India"
    );
    expect(pongal?.isHoliday).toBe(true);
    expect(pongal?.isBirthday).toBe(false);
    expect(formatCalendarEventTimeRange(pongal!)).toBe(
      "Festival / Holiday · All day"
    );

    const diwali = normalizeGoogleCalendarEvent(
      {
        id: "hol_diwali",
        summary: "Diwali",
        start: { date: "2027-10-29" },
        end: { date: "2027-10-30" },
      },
      "en.indian#holiday@group.v.calendar.google.com",
      "Holidays in India"
    )!;

    const octEvents = getCalendarEventsInMonth([pongal!, diwali], "2027-10");
    expect(octEvents.map((e) => e.id)).toEqual([diwali.id]);
  });

  it("detects Gmail/Gemini auto-generated ticket events, popup reminders, and app-created primary birthdays", () => {
    const movieTicket = normalizeGoogleCalendarEvent(
      {
        id: "gmail_movie_pvr",
        summary: "Pushpa 3 - PVR IMAX",
        eventType: "fromGmail",
        organizer: { email: "noreply@bookmyshow.com" },
        reminders: {
          useDefault: false,
          overrides: [
            { method: "email", minutes: 180 },
            { method: "popup", minutes: 45 },
          ],
        },
        start: { dateTime: "2027-02-14T19:30:00+05:30", timeZone: "Asia/Kolkata" },
        end: { dateTime: "2027-02-14T22:15:00+05:30", timeZone: "Asia/Kolkata" },
        location: "PVR Phoenix Marketcity",
      },
      "primary",
      "Alan Primary",
      "Asia/Kolkata"
    );

    expect(movieTicket).not.toBeNull();
    expect(movieTicket?.isFromGmail).toBe(true);
    expect(movieTicket?.eventType).toBe("fromGmail");
    expect(movieTicket?.reminderMinutes).toBe(45);
    expect(movieTicket?.isBirthday).toBe(false);
    expect(movieTicket?.isHoliday).toBe(false);

    const appBirthday = normalizeGoogleCalendarEvent(
      {
        id: "app_bday_1",
        summary: "Mom's Birthday",
        eventType: "default",
        extendedProperties: {
          private: { trackerKind: "birthday" },
        },
        reminders: {
          useDefault: false,
          overrides: [{ method: "popup", minutes: 540 }],
        },
        start: { date: "2027-03-10" },
        end: { date: "2027-03-11" },
      },
      "primary",
      "Alan Primary",
      "Asia/Kolkata"
    );

    expect(appBirthday).not.toBeNull();
    expect(appBirthday?.isBirthday).toBe(true);
    expect(appBirthday?.isFromGmail).toBe(false);
    expect(appBirthday?.reminderMinutes).toBe(540);
    expect(formatCalendarEventTimeRange(appBirthday!)).toBe("Birthday · All day");
  });
});
