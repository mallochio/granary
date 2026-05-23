import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { processMeeting } from "./process-meeting"

describe("processMeeting status", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("marks a meeting as processed after artifacts are written", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-process-status-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: "Planning", status: "imported", sourceMediaPath: "source.mp4", localPath: meetingPath, createdAt: "now", updatedAt: "now", speakers: [] }))

    await processMeeting({
      meetingPath,
      runCommand: async () => {},
      transcriptionProvider: { async transcribe() { return { speakers: [], segments: [] } } },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
      llmProvider: { async complete() { return { text: "Notes" } } },
    })

    const meeting = await Bun.file(join(meetingPath, "meeting.json")).json()
    expect(meeting.status).toBe("processed")
  })
})
