import { describe, expect, test } from "bun:test"

import { normalizeSpeakerTranscript } from "./normalize-transcript"

describe("normalizeSpeakerTranscript", () => {
  test("normalizes provider utterances into speakers and transcript segments", () => {
    const result = normalizeSpeakerTranscript([
      { speaker: "A", start: 1.2, end: 3.4, text: "Hello" },
      { speaker: "B", start: 4, end: 5, text: "Hi" },
    ])

    expect(result.speakers).toEqual([
      { id: "speaker_a", label: "Speaker A", source: "diarization" },
      { id: "speaker_b", label: "Speaker B", source: "diarization" },
    ])
    expect(result.segments[0]).toEqual({ id: "t_000001200_000003400", speakerId: "speaker_a", startMs: 1200, endMs: 3400, text: "Hello" })
  })
})
