import { describe, expect, test } from "bun:test"

import { synthesizeTimeline } from "./synthesize-timeline"

describe("synthesizeTimeline", () => {
  test("combines transcript segments and social signals into a sorted timeline", () => {
    const timeline = synthesizeTimeline({
      meetingId: "m1",
      transcript: {
        speakers: [{ id: "speaker_a", label: "Speaker A" }],
        segments: [
          { id: "t1", speakerId: "speaker_a", startMs: 10_000, endMs: 20_000, text: "I'm not sure." }
        ]
      },
      socialSignals: [
        {
          id: "s1",
          signal: "hesitation",
          startMs: 12_000,
          endMs: 14_000,
          speakerId: "speaker_a",
          probability: "high",
        },
      ],
    })

    expect(timeline.meetingId).toBe("m1")
    expect(timeline.events.length).toBe(2)
    expect(timeline.events[0].type).toBe("transcript")
    expect(timeline.events[1].type).toBe("social_signal")
    expect(timeline.events[1].startMs).toBe(12_000)
    if (timeline.events[0].type === "transcript") {
      expect(timeline.events[0].linkedSignalIds).toContain("s1")
    }
  })
})
