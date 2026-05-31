import { describe, expect, test } from "bun:test"

import { detectVideoTiles } from "./detect-video-tiles"

describe("detectVideoTiles", () => {
  test("returns geometry tile tracks from ffprobe dimensions", async () => {
    const tiles = await detectVideoTiles({
      videoPath: "meeting.mp4",
      cropPaddingPx: 0,
      ffprobe: async () => ({ width: 1280, height: 720, durationMs: 60_000 }),
      transcript: {
        speakers: [
          { id: "speaker_a", label: "A", source: "diarization" },
          { id: "speaker_b", label: "B", source: "diarization" },
          { id: "speaker_c", label: "C", source: "diarization" },
          { id: "speaker_d", label: "D", source: "diarization" },
        ],
        segments: [],
      },
    })

    expect(tiles).toHaveLength(4)
    expect(tiles[1].rect.x).toBe(640)
  })

  test("returns no tiles when dimensions are unavailable", async () => {
    const tiles = await detectVideoTiles({
      videoPath: "meeting.mp4",
      cropPaddingPx: 0,
      ffprobe: async () => ({}),
      transcript: { speakers: [{ id: "speaker_a", label: "A", source: "diarization" }], segments: [] },
    })

    expect(tiles).toEqual([])
  })
})
