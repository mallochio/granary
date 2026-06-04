import { describe, expect, test } from "bun:test"

import { enrichNotesWithFrames } from "./enrich-notes-with-frames"

describe("enrichNotesWithFrames", () => {
  test("appends visual gallery for presentation triggers when notes omit embeds", () => {
    const manifest = {
      meetingId: "m1",
      extractedAt: "2026-01-01T00:00:00.000Z",
      frames: [
        {
          id: "f_00_01_500",
          startMs: 1500,
          path: "frames/f_00_01_500.jpg",
          trigger: "visual_phrase",
          caption: "Revenue slide",
        },
      ],
    }

    const enriched = enrichNotesWithFrames("# Decisions\nApprove plan [00:01].", manifest)
    expect(enriched).toContain("## Visual References")
    expect(enriched).toContain("![Revenue slide](frames/f_00_01_500.jpg)")
  })

  test("adds missing embeds for referenced frame ids", () => {
    const manifest = {
      meetingId: "m1",
      extractedAt: "2026-01-01T00:00:00.000Z",
      frames: [
        {
          id: "f_00_02_000",
          startMs: 2000,
          path: "frames/f_00_02_000.jpg",
          trigger: "visual_phrase",
          caption: "Chart",
        },
      ],
    }

    const enriched = enrichNotesWithFrames("# Summary\nSee f_00_02_000 for the chart.", manifest)
    expect(enriched).toContain("![Chart](frames/f_00_02_000.jpg)")
  })
})
