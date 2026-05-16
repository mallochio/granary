import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { processMeeting } from "./process-meeting"

describe("processMeeting clip signal remapping", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("remaps clip-relative social signals to meeting timeline", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-remap-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: "Planning", status: "imported", sourceMediaPath: "source.mp4", localPath: meetingPath, createdAt: "now", updatedAt: "now", speakers: [] }))

    await processMeeting({
      meetingPath,
      runCommand: async () => {},
      transcriptionProvider: { async transcribe() { return { speakers: [], segments: [{ id: "t1", speakerId: "speaker_a", startMs: 5000, endMs: 8000, text: "Hello" }] } } },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [{ signal: "hesitation", startMs: 1000, endMs: 1500, probability: "high" }] } } },
      llmProvider: { async complete() { return { text: "Notes" } } },
    })

    const social = await Bun.file(join(meetingPath, "analysis", "social.normalized.json")).json()
    expect(social.signals[0]).toMatchObject({ signal: "hesitation", meetingStartMs: 4000, meetingEndMs: 4500, attribution: { speakerId: "speaker_a" } })
  })
})
