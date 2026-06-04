import { describe, expect, test } from "bun:test"

import { planVisualFrameCandidates } from "./plan-visual-frame-candidates"

describe("planVisualFrameCandidates", () => {
  test("prioritizes visual phrases over sparse samples", () => {
    const candidates = planVisualFrameCandidates({
      transcript: {
        speakers: [{ id: "a", label: "A" }],
        segments: [
          { id: "t1", speakerId: "a", startMs: 90_000, endMs: 95_000, text: "As you can see on this slide, revenue grew." },
          { id: "t2", speakerId: "a", startMs: 180_000, endMs: 185_000, text: "Next topic." },
        ],
      },
      durationMs: 240_000,
      config: { maxFrames: 5, minGapMs: 5000, longMonologueMs: 30_000, sparseSampleIntervalMs: 90_000 },
    })

    expect(candidates.some((candidate) => candidate.trigger === "visual_phrase")).toBe(true)
    expect(candidates[0].trigger).toBe("visual_phrase")
  })

  test("returns empty for short audio-only style transcript without cues", () => {
    const candidates = planVisualFrameCandidates({
      transcript: {
        speakers: [{ id: "a", label: "A" }],
        segments: [{ id: "t1", speakerId: "a", startMs: 0, endMs: 5000, text: "Hello everyone." }],
      },
      durationMs: 5000,
      config: { maxFrames: 5, minGapMs: 5000, longMonologueMs: 30_000, sparseSampleIntervalMs: 90_000 },
    })

    expect(candidates).toHaveLength(0)
  })
})
