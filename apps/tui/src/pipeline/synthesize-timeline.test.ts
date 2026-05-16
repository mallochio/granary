import { describe, expect, test } from "bun:test"

import { synthesizeTimeline } from "./synthesize-timeline"

describe("synthesizeTimeline", () => {
  test("attaches a single-speaker social signal to the overlapping transcript segment", () => {
    const timeline = synthesizeTimeline({
      transcript: [
        { id: "t1", speakerId: "speaker_a", startMs: 10_000, endMs: 20_000, text: "I'm not sure." },
      ],
      socialSignals: [
        {
          id: "s1",
          signal: "hesitation",
          meetingStartMs: 12_000,
          meetingEndMs: 14_000,
          attribution: { type: "single_speaker_clip", speakerId: "speaker_a", confidence: 1 },
        },
      ],
    })

    expect(timeline.transcriptRows[0].signalIds).toEqual(["s1"])
  })
})
