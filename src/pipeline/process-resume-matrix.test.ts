import { describe, expect, test } from "bun:test"

import { shouldRunExtractAudio, shouldRunNotes, shouldRunSocial, shouldRunTimeline, shouldRunTranscribe, socialSkipReason } from "./process-stage-artifacts"

describe("process resume matrix", () => {
  test("from transcribing skips audio extract", () => {
    expect(shouldRunExtractAudio("transcribing", true, true)).toBe(false)
    expect(shouldRunTranscribe("transcribing", false)).toBe(true)
  })

  test("from social skips transcribe when transcript exists", () => {
    expect(shouldRunTranscribe("social", true)).toBe(false)
    expect(shouldRunSocial("social", true)).toBe(true)
  })

  test("skips social for audio-only meetings and when disabled in config", () => {
    expect(shouldRunSocial("scratch", false)).toBe(false)
    expect(shouldRunSocial("social", false)).toBe(false)
    expect(shouldRunSocial("scratch", true, false)).toBe(false)
    expect(socialSkipReason(false, true)).toBe("audio_only")
    expect(socialSkipReason(true, false)).toBe("social_disabled")
    expect(socialSkipReason(true, true)).toBeUndefined()
  })

  test("from notes runs notes when missing", () => {
    expect(shouldRunTimeline("notes")).toBe(false)
    expect(shouldRunNotes("notes", false)).toBe(true)
  })
})
