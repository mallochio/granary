import { describe, expect, test } from "bun:test"

import { findConferenceUrl, isConferenceEvent } from "./conference-link"

describe("conference-link", () => {
  test("detects meet and zoom urls", () => {
    expect(findConferenceUrl("Join https://meet.google.com/abc-defg-hij now")).toContain("meet.google.com")
    expect(isConferenceEvent({ summary: "Sync", description: "https://us02web.zoom.us/j/123456789" })).toBe(true)
  })
})
