import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { processMeeting } from "./process-meeting"

describe("processMeeting raw social persistence", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("writes one raw social response record per analyzed clip", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-raw-social-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: "Planning", status: "imported", sourceMediaPath: "source.mp4", localPath: meetingPath, createdAt: "now", updatedAt: "now", speakers: [] }))

    await processMeeting({
      meetingPath,
      runCommand: async () => {},
      transcriptionProvider: { async transcribe() { return { speakers: [], segments: [{ id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 4000, text: "Hello" }] } } },
      socialAnalysisProvider: { async analyzeClip() { return { requestId: "raw-1", signals: [] } } },
      llmProvider: { async complete() { return { text: "Notes" } } },
    })

    const records = (await Bun.file(join(meetingPath, "analysis", "interhuman.raw.jsonl")).text()).trim().split("\n").map((line) => JSON.parse(line))
    expect(records[0].clipId).toBe("speaker_a_000000500_000004500")
    expect(records[0].response.requestId).toBe("raw-1")
  })
})
