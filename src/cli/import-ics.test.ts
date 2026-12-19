import { describe, expect, test } from "bun:test"

import { parseIcsMeetingMetadata } from "./import-ics"

describe("parseIcsMeetingMetadata", () => {
  test("extracts title and attendees", () => {
    const metadata = parseIcsMeetingMetadata(`
BEGIN:VCALENDAR
BEGIN:VEVENT
SUMMARY:Product Sync
ATTENDEE;CN=Alice:mailto:alice@example.com
ATTENDEE;CN=Bob:mailto:bob@example.com
END:VEVENT
END:VCALENDAR
`)
    expect(metadata.title).toBe("Product Sync")
    expect(metadata.attendees).toEqual(["Alice", "Bob"])
  })

  test("reads calendar-app attendee lines with parameters before CN and quoted names", () => {
    const metadata = parseIcsMeetingMetadata([
      "BEGIN:VEVENT",
      "SUMMARY:Planning",
      "ORGANIZER;CN=Sid Mallo:mailto:sid@example.com",
      'ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;CN="Doe, Jane";X-NUM-GUESTS=0:mailto:jane@example.com',
      "ATTENDEE;ROLE=REQ-PARTICIPANT;CN=Sid Mallo:mailto:sid@example.com",
      "ATTENDEE;RSVP=TRUE:mailto:nocn@example.com",
      "END:VEVENT",
    ].join("\r\n"))
    expect(metadata.attendees).toEqual(["Sid Mallo", "Doe, Jane"])
  })
})
