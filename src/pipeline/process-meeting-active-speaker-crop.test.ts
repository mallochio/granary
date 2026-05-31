import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { processMeeting } from "./process-meeting"

describe("processMeeting active speaker crop", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("writes crop artifacts and falls back when tile detection is unavailable", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-active-speaker-crop-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "not-a-real-video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: "Planning", status: "imported", sourceMediaPath: "source.mp4", localPath: meetingPath, createdAt: "now", updatedAt: "now", speakers: [] }))

    await processMeeting({
      meetingPath,
      activeSpeakerCrop: { enabled: true, confidenceThreshold: 0.65, cropPaddingPx: 8, tileSampleFps: 1 },
      runCommand: async () => {},
      transcriptionProvider: {
        async transcribe() {
          return {
            speakers: [{ id: "speaker_a", label: "Speaker A", source: "diarization" }],
            segments: [{ id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 5000, text: "Hello" }],
          }
        },
      },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
      llmProvider: { async complete() { return { text: "Notes" } } },
    })

    const analysisPath = join(meetingPath, "analysis")
    const cropPlans = await Bun.file(join(analysisPath, "crop-plans.json")).json() as { cropPlans: Array<{ mode: string; fallbackReason?: string }> }
    expect(cropPlans.cropPlans).toEqual([{ clipId: "speaker_a_000000500_000005500", mode: "full_frame", confidence: 0, fallbackReason: "no_tile" }])
    expect(await Bun.file(join(analysisPath, "tile-tracks.json")).exists()).toBe(true)
    expect(await Bun.file(join(analysisPath, "speaker-tile-assignments.json")).exists()).toBe(true)
  })
})
