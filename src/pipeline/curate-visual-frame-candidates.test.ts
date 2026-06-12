import { describe, expect, test } from "bun:test"

import { resolvePresentationConfig } from "../config/presentation-config"
import { createDemoVisionLlmProvider } from "../providers/llm/demo-vision-llm-provider"
import { curateVisualFrameCandidates } from "./curate-visual-frame-candidates"

describe("curateVisualFrameCandidates", () => {
  test("demo provider returns curated picks", async () => {
    const curation = await curateVisualFrameCandidates({
      meetingId: "m1",
      meetingPath: "/tmp/m1",
      meetingTitle: "Demo",
      transcript: {
        speakers: [{ id: "a", label: "A" }],
        segments: [{ id: "t1", speakerId: "a", startMs: 1000, endMs: 5000, text: "On this slide" }],
      },
      previewManifest: {
        meetingId: "m1",
        extractedAt: new Date().toISOString(),
        intervalMs: 45_000,
        frames: [
          { id: "p_00_00_000", startMs: 0, path: "frames/preview/p_00_00_000.jpg" },
          { id: "p_00_45_000", startMs: 45_000, path: "frames/preview/p_00_45_000.jpg" },
        ],
      },
      heuristicCandidates: [],
      config: resolvePresentationConfig({ curator: { enabled: true } }),
      visionProvider: createDemoVisionLlmProvider(),
    })

    expect(curation.selected.length).toBeGreaterThan(0)
    expect(curation.model).toBe("google/gemini-2.5-flash-preview")
  })
})
