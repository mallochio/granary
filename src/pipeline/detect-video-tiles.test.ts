import { describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { detectVideoTiles } from "./detect-video-tiles"

describe("detectVideoTiles", () => {
  test("returns geometry tile tracks from ffprobe dimensions", async () => {
    const result = await detectVideoTiles({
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

    expect(result.tiles).toHaveLength(4)
    expect(result.method).toBe("static_grid")
    expect(result.tiles[1].rect.x).toBe(640)
  })

  test("returns no tiles when dimensions are unavailable", async () => {
    const result = await detectVideoTiles({
      videoPath: "meeting.mp4",
      cropPaddingPx: 0,
      ffprobe: async () => ({}),
      transcript: { speakers: [{ id: "speaker_a", label: "A", source: "diarization" }], segments: [] },
    })

    expect(result).toMatchObject({ tiles: [], method: "none", fallbackReason: "no_tile" })
  })

  test("samples ppm frames and prefers sampled-frame detections", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "granary-tile-frames-"))
    try {
      await mkdir(tempDir, { recursive: true })
      const result = await detectVideoTiles({
        videoPath: "meeting.mp4",
        cropPaddingPx: 0,
        framesPath: tempDir,
        tileSampleFps: 1,
        ffprobe: async () => ({ width: 100, height: 50, durationMs: 1000 }),
        runCommand: async () => {
          await Bun.write(join(tempDir, "frame_0001.ppm"), ppmWithVerticalGutter(100, 50, 50))
        },
        transcript: {
          speakers: [
            { id: "speaker_a", label: "A", source: "diarization" },
            { id: "speaker_b", label: "B", source: "diarization" },
          ],
          segments: [],
        },
      })

      expect(result.method).toBe("sampled_frame")
      expect(result.sampledFrameCount).toBe(1)
      expect(result.tiles.length).toBeGreaterThanOrEqual(2)
    } finally {
      await rm(tempDir, { recursive: true, force: true })
    }
  })

  test("samples frames from clip windows for later speaker turns", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "granary-tile-clip-frames-"))
    const sampledCommands: string[][] = []
    try {
      const result = await detectVideoTiles({
        videoPath: "meeting.mp4",
        cropPaddingPx: 0,
        framesPath: tempDir,
        tileSampleFps: 1,
        ffprobe: async () => ({ width: 100, height: 50, durationMs: 600_000 }),
        clips: [{
          id: "speaker_a_000300000_000303000",
          speakerId: "speaker_a",
          sourceStartMs: 300_000,
          sourceEndMs: 303_000,
          durationMs: 3000,
          reason: "speaker_turn",
          containsSingleExpectedSpeaker: true,
          qualityWarnings: [],
        }],
        runCommand: async (command) => {
          sampledCommands.push(command)
          await Bun.write(command.at(-1) as string, ppmWithVerticalGutter(100, 50, 50))
        },
        transcript: {
          speakers: [
            { id: "speaker_a", label: "A", source: "diarization" },
            { id: "speaker_b", label: "B", source: "diarization" },
          ],
          segments: [],
        },
      })

      expect(sampledCommands[0]).toContain("300.000")
      expect(result.frames[0].timestampMs).toBe(300_000)
      expect(result.tiles.length).toBeGreaterThanOrEqual(2)
    } finally {
      await rm(tempDir, { recursive: true, force: true })
    }
  })
})

function ppmWithVerticalGutter(width: number, height: number, gutterX: number): Uint8Array {
  const header = new TextEncoder().encode(`P6\n${width} ${height}\n255\n`)
  const pixels = new Uint8Array(width * height * 3)
  for (let index = 0; index < pixels.length; index += 3) {
    pixels[index] = 120
    pixels[index + 1] = 120
    pixels[index + 2] = 120
  }
  for (let y = 0; y < height; y++) {
    const offset = ((y * width) + gutterX) * 3
    pixels[offset] = 0
    pixels[offset + 1] = 0
    pixels[offset + 2] = 0
  }
  const file = new Uint8Array(header.length + pixels.length)
  file.set(header)
  file.set(pixels, header.length)
  return file
}
