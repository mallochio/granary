import { describe, expect, test } from "bun:test"

import { synthesizeTimeline } from "./synthesize-timeline"

describe("synthesizeTimeline", () => {
  test("turns transcript segments into a timeline sorted by start time", () => {
    const timeline = synthesizeTimeline({
      meetingId: "m1",
      transcript: {
        speakers: [{ id: "speaker_a", label: "Speaker A" }],
        segments: [
          { id: "t2", speakerId: "speaker_a", startMs: 20_000, endMs: 25_000, text: "Let's ship it." },
          { id: "t1", speakerId: "speaker_a", startMs: 10_000, endMs: 20_000, text: "I'm not sure." },
        ],
      },
    })

    expect(timeline.meetingId).toBe("m1")
    expect(timeline.events.map((event) => event.id)).toEqual(["t1", "t2"])
    expect(timeline.events[0]).toEqual({
      id: "t1",
      type: "transcript",
      startMs: 10_000,
      endMs: 20_000,
      speakerId: "speaker_a",
      text: "I'm not sure.",
    })
  })
})
