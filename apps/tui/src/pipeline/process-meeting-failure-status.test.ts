import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { processMeeting } from "./process-meeting"

describe("processMeeting failure status", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("marks a meeting as failed when processing throws", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-process-failure-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: "Planning", status: "imported", sourceMediaPath: "source.mp4", localPath: meetingPath, createdAt: "now", updatedAt: "now", speakers: [] }))

    await expect(processMeeting({
      meetingPath,
      runCommand: async () => {},
      transcriptionProvider: { async transcribe() { throw new Error("transcription failed") } },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
      llmProvider: { async complete() { return { text: "Notes" } } },
    })).rejects.toThrow("transcription failed")

    const meeting = await Bun.file(join(meetingPath, "meeting.json")).json()
    expect(meeting.status).toBe("failed")
  })
})
