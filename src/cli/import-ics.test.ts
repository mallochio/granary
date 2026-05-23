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
})
