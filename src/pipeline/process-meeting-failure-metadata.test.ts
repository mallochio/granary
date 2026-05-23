import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { processMeeting } from "./process-meeting"

describe("processMeeting failure metadata", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("persists error message and failed stage in meeting.json when processing throws", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-failure-metadata-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1",
      title: "Planning",
      status: "imported",
      sourceMediaPath: "source.mp4",
      localPath: meetingPath,
      createdAt: "now",
      updatedAt: "now",
      speakers: [],
    }))

    await expect(processMeeting({
      meetingPath,
      runCommand: async () => {},
      transcriptionProvider: { async transcribe() { throw new Error("transcription failed") } },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
      llmProvider: { async complete() { return { text: "Notes" } } },
    })).rejects.toThrow("transcription failed")

    const meeting = await Bun.file(join(meetingPath, "meeting.json")).json()
    expect(meeting.status).toBe("failed")
    expect(meeting.lastError).toBeDefined()
    expect(meeting.lastError.message).toBe("transcription failed")
    expect(meeting.lastError.stage).toBe("transcribing")
  })
})
