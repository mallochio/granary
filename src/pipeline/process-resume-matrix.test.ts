import { describe, expect, test } from "bun:test"

import { shouldRunExtractAudio, shouldRunNotes, shouldRunSocial, shouldRunTimeline, shouldRunTranscribe } from "./process-stage-artifacts"

describe("process resume matrix", () => {
  test("from transcribing skips audio extract", () => {
    expect(shouldRunExtractAudio("transcribing", true, true)).toBe(false)
    expect(shouldRunTranscribe("transcribing", false)).toBe(true)
  })

  test("from social skips transcribe when transcript exists", () => {
    expect(shouldRunTranscribe("social", true)).toBe(false)
    expect(shouldRunSocial("social", true)).toBe(true)
  })

  test("from notes runs notes when missing", () => {
    expect(shouldRunTimeline("notes")).toBe(false)
    expect(shouldRunNotes("notes", false)).toBe(true)
  })
})
