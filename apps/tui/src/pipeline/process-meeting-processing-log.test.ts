import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { processMeeting } from "./process-meeting"

describe("processMeeting processing log", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("writes processing-log.jsonl with stage transitions when processing succeeds", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-processing-log-"))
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

    await processMeeting({
      meetingPath,
      runCommand: async () => {},
      transcriptionProvider: { async transcribe() { return { speakers: [], segments: [] } } },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
      llmProvider: { async complete() { return { text: "Notes" } } },
    })

    const logPath = join(meetingPath, "analysis", "processing-log.jsonl")
    const logContent = await Bun.file(logPath).text()
    const logEntries = logContent.trim().split("\n").map(line => JSON.parse(line))

    expect(logEntries.length).toBeGreaterThan(0)
    expect(logEntries[0]).toHaveProperty("stage")
    expect(logEntries[0]).toHaveProperty("timestamp")
    expect(logEntries[0]).toHaveProperty("status")

    const stages = logEntries.map((entry: { stage: string }) => entry.stage)
    expect(stages).toContain("extracting_audio")
    expect(stages).toContain("transcribing")
    expect(stages).toContain("segmenting_video")
    expect(stages).toContain("synthesizing_timeline")
    expect(stages).toContain("generating_notes")
  })
})
