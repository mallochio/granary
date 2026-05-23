import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { processMeeting } from "./process-meeting"

describe("processMeeting clears lastError", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("clears lastError after successful processing", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-clear-error-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1",
      title: "Planning",
      status: "failed",
      sourceMediaPath: "x.mp4",
      localPath: meetingPath,
      createdAt: "now",
      updatedAt: "now",
      speakers: [],
      lastError: { message: "old", stage: "transcribing" },
    }))

    await processMeeting({
      meetingPath,
      runCommand: async () => {},
      transcriptionProvider: {
        async transcribe() {
          return {
            speakers: [{ id: "speaker_a", label: "A", source: "diarization" }],
            segments: [{ id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 3000, text: "Hi" }],
          }
        },
      },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
      llmProvider: { async complete() { return { text: "# Summary\nok" } } },
      clipPlanning: { mergeGapMs: 750, paddingMs: 0, minDurationMs: 0, maxClipDurationMs: 120_000 },
    })

    const meeting = await Bun.file(join(meetingPath, "meeting.json")).json()
    expect(meeting.status).toBe("processed")
    expect(meeting.lastError).toBeUndefined()
    expect(meeting.speakers.length).toBeGreaterThan(0)
  })
})
