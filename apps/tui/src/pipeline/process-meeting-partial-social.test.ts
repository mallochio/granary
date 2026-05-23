import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { processMeeting } from "./process-meeting"

describe("processMeeting partial social", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("continues when one clip social analysis fails", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-partial-social-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1",
      title: "Planning",
      status: "imported",
      sourceMediaPath: "x.mp4",
      localPath: meetingPath,
      createdAt: "now",
      updatedAt: "now",
      speakers: [],
    }))

    let clipCalls = 0
    await processMeeting({
      meetingPath,
      runCommand: async () => {},
      transcriptionProvider: {
        async transcribe() {
          return {
            speakers: [{ id: "speaker_a", label: "A", source: "diarization" }],
            segments: [
              { id: "t1", speakerId: "speaker_a", startMs: 5000, endMs: 9000, text: "One" },
              { id: "t2", speakerId: "speaker_b", startMs: 10_000, endMs: 14_000, text: "Two" },
            ],
          }
        },
      },
      socialAnalysisProvider: {
        async analyzeClip() {
          clipCalls++
          if (clipCalls === 1) throw new Error("interhuman down")
          return { signals: [{ signal: "engagement", startMs: 0, endMs: 1000, probability: "high" }] }
        },
      },
      llmProvider: { async complete() { return { text: "# Summary\nok" } } },
      clipPlanning: { mergeGapMs: 750, paddingMs: 0, minDurationMs: 0, maxClipDurationMs: 120_000 },
    })

    const meeting = await Bun.file(join(meetingPath, "meeting.json")).json()
    expect(meeting.status).toBe("processed")
    expect(meeting.socialAnalysisPartial).toBe(true)
    const social = await Bun.file(join(meetingPath, "analysis", "social.normalized.json")).json()
    expect(social.signals.length).toBeGreaterThan(0)
  })
})
