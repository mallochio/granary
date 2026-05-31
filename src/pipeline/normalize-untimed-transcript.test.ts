import { describe, expect, test } from "bun:test"

import { applyAudioDurationToUntimedTranscript } from "./normalize-untimed-transcript"

describe("applyAudioDurationToUntimedTranscript", () => {
  test("fills a single untimed segment with the audio duration", () => {
    const transcript = {
      speakers: [{ id: "speaker_a", label: "Speaker A", source: "diarization" as const }],
      segments: [{ id: "t1", speakerId: "speaker_a", startMs: 0, endMs: 0, text: "Hello" }],
    }

    expect(applyAudioDurationToUntimedTranscript(transcript, 30_000)).toEqual({
      speakers: transcript.speakers,
      segments: [{ ...transcript.segments[0], startMs: 0, endMs: 30_000 }],
    })
  })

  test("leaves timed transcripts unchanged", () => {
    const transcript = {
      speakers: [],
      segments: [{ id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 4000, text: "Hello" }],
    }

    expect(applyAudioDurationToUntimedTranscript(transcript, 30_000)).toBe(transcript)
  })
})
