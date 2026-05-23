import { describe, expect, test } from "bun:test"

import { parseCalendarEvents, upcomingMeetings } from "./calendar-source"

describe("calendar source", () => {
  test("parses ICS events and lists upcoming", () => {
    const events = parseCalendarEvents(`
BEGIN:VCALENDAR
BEGIN:VEVENT
UID:1
SUMMARY:Product Sync
LOCATION:https://meet.google.com/abc-defg-hij
DTSTART:20990101T150000Z
DTEND:20990101T160000Z
END:VEVENT
END:VCALENDAR
`)
    const upcoming = upcomingMeetings(events, new Date("2099-01-01T14:00:00Z"))
    expect(upcoming[0]?.title).toBe("Product Sync")
  })
})
