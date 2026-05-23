import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { processMeeting } from "./process-meeting"

describe("processMeeting processing status", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("marks a meeting as processing before provider work starts", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-process-start-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: "Planning", status: "imported", sourceMediaPath: "source.mp4", localPath: meetingPath, createdAt: "now", updatedAt: "now", speakers: [] }))
    const statuses: string[] = []

    await processMeeting({
      meetingPath,
      runCommand: async () => {},
      transcriptionProvider: { async transcribe() {
        statuses.push((await Bun.file(join(meetingPath, "meeting.json")).json()).status)
        return { speakers: [], segments: [] }
      } },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
      llmProvider: { async complete() { return { text: "Notes" } } },
    })

    expect(statuses).toEqual(["processing"])
  })
})
