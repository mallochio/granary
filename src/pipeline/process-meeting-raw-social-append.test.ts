import { afterEach, describe, expect, test } from "bun:test"
import { randomUUID } from "node:crypto"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { processMeeting } from "./process-meeting"

describe("processMeeting raw social JSONL append", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test.serial("keeps one raw response line for each analyzed clip", async () => {
    tempDir = await mkdtemp(join(tmpdir(), `granary-raw-social-append-${randomUUID()}-`))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: "Planning", status: "imported", sourceMediaPath: "source.mp4", localPath: meetingPath, createdAt: "now", updatedAt: "now", speakers: [] }))
    let requestNumber = 0

    await processMeeting({
      meetingPath,
      runCommand: async (command) => {
        const outputPath = command[command.length - 1]
        if (typeof outputPath === "string" && outputPath.endsWith(".mp4")) {
          // Unique bytes per clip so social-cache keys do not collide under parallel workers.
          await Bun.write(outputPath, `clip-${outputPath}`)
        }
      },
      transcriptionProvider: { async transcribe() { return { speakers: [], segments: [
        { id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 4000, text: "Hello" },
        { id: "t2", speakerId: "speaker_b", startMs: 7000, endMs: 10000, text: "Hi" },
      ] } } },
      socialAnalysisProvider: { async analyzeClip() { requestNumber += 1; return { requestId: `raw-${requestNumber}`, signals: [] } } },
      llmProvider: { async complete() { return { text: "Notes" } } },
    })

    const lines = (await Bun.file(join(meetingPath, "analysis", "interhuman.raw.jsonl")).text()).trim().split("\n")
    expect(lines.map((line) => JSON.parse(line).response.requestId)).toEqual(["raw-1", "raw-2"])
  })
})
