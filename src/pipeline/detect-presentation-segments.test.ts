import { describe, expect, test } from "bun:test"

import { DEFAULT_PRESENTATION_CONFIG } from "../config/presentation-config"
import { detectPresentationSegments } from "./detect-presentation-segments"

describe("detectPresentationSegments", () => {
  test("detects a segment when visual phrases cluster", () => {
    const segments = detectPresentationSegments({
      transcript: {
        speakers: [{ id: "a", label: "A" }],
        segments: [
          {
            id: "t1",
            speakerId: "a",
            startMs: 60_000,
            endMs: 120_000,
            text: "As you can see on this slide, revenue grew. Let me walk you through the chart.",
          },
        ],
      },
      frames: {
        meetingId: "m1",
        extractedAt: "now",
        frames: [
          { id: "f_01_00_000", startMs: 65_000, path: "frames/f_01_00_000.jpg", trigger: "visual_phrase" },
          { id: "f_01_30_000", startMs: 90_000, path: "frames/f_01_30_000.jpg", trigger: "visual_phrase" },
        ],
      },
      durationMs: 180_000,
      config: DEFAULT_PRESENTATION_CONFIG,
    })

    expect(segments.length).toBe(1)
    expect(segments[0].frameIds.length).toBeGreaterThanOrEqual(2)
  })
})
