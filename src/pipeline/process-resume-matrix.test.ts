import { describe, expect, test } from "bun:test"

import { shouldRunExtractAudio, shouldRunNotes, shouldRunTimeline, shouldRunTranscribe } from "./process-stage-artifacts"

describe("process resume matrix", () => {
  test("from transcript skips audio extract and transcription when artifacts exist", () => {
    expect(shouldRunExtractAudio("transcript", true, true)).toBe(false)
    expect(shouldRunExtractAudio("transcript", false, true)).toBe(true)
    expect(shouldRunTranscribe("transcript", true)).toBe(false)
    expect(shouldRunTranscribe("transcript", false)).toBe(true)
  })

  test("from scratch reruns every stage", () => {
    expect(shouldRunExtractAudio("scratch", true, true)).toBe(true)
    expect(shouldRunTranscribe("scratch", true)).toBe(true)
    expect(shouldRunTimeline("scratch")).toBe(true)
    expect(shouldRunNotes("scratch", true)).toBe(true)
  })

  test("from notes runs notes only when missing", () => {
    expect(shouldRunTimeline("notes")).toBe(false)
    expect(shouldRunNotes("notes", false)).toBe(true)
    expect(shouldRunNotes("notes", true)).toBe(false)
    expect(shouldRunNotes("transcript", false)).toBe(false)
  })
})
