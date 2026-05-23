import { describe, expect, test } from "bun:test"

import { remapClipSignalsToMeeting } from "./remap-social-signals"

describe("remapClipSignalsToMeeting", () => {
  test("maps clip-relative Interhuman signals to meeting time and speaker attribution", () => {
    const signals = remapClipSignalsToMeeting({
      clipId: "clip1",
      speakerId: "speaker_a",
      sourceStartMs: 10000,
      signals: [{ signal: "hesitation", startMs: 1000, endMs: 2500, probability: "high" }],
    })

    expect(signals[0]).toEqual({
      id: "clip1_000011000_000012500_hesitation",
      clipId: "clip1",
      signal: "hesitation",
      startMs: 11000,
      endMs: 12500,
      probability: "high",
      speakerId: "speaker_a",
    })
  })
})
