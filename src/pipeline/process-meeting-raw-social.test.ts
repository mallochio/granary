import { afterEach, describe, expect, test } from "bun:test"
import { randomUUID } from "node:crypto"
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

  test("keeps one raw response line for each analyzed clip", async () => {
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
          await Bun.write(outputPath, `clip-${outputPath}`)
        }
      },
      transcriptionProvider: {
        async transcribe() {
          return {
            speakers: [],
            segments: [
              { id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 4000, text: "Hello" },
              { id: "t2", speakerId: "speaker_b", startMs: 7000, endMs: 10000, text: "Hi" },
            ],
          }
        },
      },
      socialAnalysisProvider: {
        async analyzeClip() {
          requestNumber += 1
          return { requestId: `raw-${requestNumber}`, signals: [] }
        },
      },
      llmProvider: { async complete() { return { text: "Notes" } } },
    })

    const lines = (await Bun.file(join(meetingPath, "analysis", "interhuman.raw.jsonl")).text()).trim().split("\n")
    expect(lines.map((line) => JSON.parse(line).clipId)).toEqual([
      "speaker_a_000000500_000004500",
      "speaker_b_000006500_000010500",
    ])
  })

  test("writes valid JSONL objects with response metadata when present", async () => {
    tempDir = await mkdtemp(join(tmpdir(), `granary-raw-social-append-jsonl-${randomUUID()}-`))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: "Planning", status: "imported", sourceMediaPath: "source.mp4", localPath: meetingPath, createdAt: "now", updatedAt: "now", speakers: [] }))

    await processMeeting({
      meetingPath,
      runCommand: async (command) => {
        const outputPath = command[command.length - 1]
        if (typeof outputPath === "string" && outputPath.endsWith(".mp4")) {
          await Bun.write(outputPath, `clip-${outputPath}`)
        }
      },
      transcriptionProvider: {
        async transcribe() {
          return {
            speakers: [],
            segments: [
              { id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 4000, text: "Hello" },
              { id: "t2", speakerId: "speaker_b", startMs: 7000, endMs: 10000, text: "Hi" },
            ],
          }
        },
      },
      socialAnalysisProvider: {
        async analyzeClip() {
          return { requestId: randomUUID(), quality: { score: 80 }, raw: { source: "test" }, signals: [] }
        },
      },
      llmProvider: { async complete() { return { text: "Notes" } } },
    })

    const text = await Bun.file(join(meetingPath, "analysis", "interhuman.raw.jsonl")).text()
    const lines = text.trim().split("\n")
    const objects = lines.map((line) => JSON.parse(line))
    expect(objects.length).toBeGreaterThan(0)
    for (const obj of objects) {
      expect(obj).toHaveProperty("response")
      expect(typeof obj.response.requestId).toBe("string")
      expect(obj.response.requestId.length).toBeGreaterThan(0)
      expect(obj.response.quality.score).toBe(80)
      expect(obj.response.raw.source).toBe("test")
    }
  })
})
