import { describe, expect, test } from "bun:test"

import { attachSignalsToTranscriptRows } from "./attach-transcript-signals"

describe("attachSignalsToTranscriptRows", () => {
  test("only attaches signals from the same speaker with overlap", () => {
    const rows = attachSignalsToTranscriptRows(
      [{ id: "t1", speakerId: "speaker_a", startMs: 0, endMs: 5000, text: "Hello" }],
      [
        { id: "s1", speakerId: "speaker_a", startMs: 1000, endMs: 2000, signal: "hesitation" },
        { id: "s2", speakerId: "speaker_b", startMs: 1000, endMs: 2000, signal: "agreement" },
      ],
    )

    expect(rows[0].signalLabels).toEqual(["hesitation"])
  })
})
