import { describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { analyzeSocialClips } from "./analyze-social-clips"

describe("analyzeSocialClips crop plans", () => {
  test("passes crop rectangles to the clip command builder when confident", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "granary-crop-social-"))
    const commands: Array<{ crop?: { x: number; y: number; width: number; height: number } }> = []
    try {
      await analyzeSocialClips({
        clips: [{
          id: "speaker_a_000000000_000003000",
          speakerId: "speaker_a",
          sourceStartMs: 0,
          sourceEndMs: 3000,
          durationMs: 3000,
          reason: "speaker_turn",
          containsSingleExpectedSpeaker: true,
          qualityWarnings: [],
        }],
        clipsPath: tempDir,
        originalMediaPath: "meeting.mp4",
        rawSocialPath: join(tempDir, "raw.jsonl"),
        cropPlans: [{
          clipId: "speaker_a_000000000_000003000",
          mode: "crop",
          rect: { x: 10, y: 20, width: 300, height: 200 },
          confidence: 0.8,
        }],
        runCommand: async () => {},
        buildSpeakerClipCommand: (clip) => {
          commands.push({ crop: clip.crop })
          return ["ffmpeg", clip.outputPath]
        },
        socialProvider: { async analyzeClip() { return { signals: [] } } },
        logStage: async () => {},
      })

      expect(commands[0].crop).toEqual({ x: 10, y: 20, width: 300, height: 200 })
    } finally {
      await rm(tempDir, { recursive: true, force: true })
    }
  })
})
