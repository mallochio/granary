import { describe, expect, test } from "bun:test"

import { mergeFrameCandidates } from "./merge-frame-candidates"
import { DEFAULT_VISUAL_FRAMES_CONFIG } from "./visual-frames-config"

describe("mergeFrameCandidates", () => {
  test("adds curator picks and keeps high-priority heuristics", () => {
    const merged = mergeFrameCandidates({
      heuristic: [
        { startMs: 1500, trigger: "visual_phrase", priority: 100, captionHint: "slide" },
        { startMs: 90_000, trigger: "sparse_sample", priority: 10 },
      ],
      curation: {
        meetingId: "m1",
        model: "demo",
        curatedAt: new Date().toISOString(),
        previewFrameCount: 2,
        droppedHeuristicCount: 0,
        selected: [{ startMs: 45_000, source: "curator", reason: "Chart change" }],
      },
      config: DEFAULT_VISUAL_FRAMES_CONFIG,
    })

    expect(merged.some((candidate) => candidate.startMs === 45_000 && candidate.trigger === "curator")).toBe(true)
    expect(merged.some((candidate) => candidate.trigger === "visual_phrase")).toBe(true)
  })
})
