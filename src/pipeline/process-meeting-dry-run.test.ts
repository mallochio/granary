import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { processMeeting } from "./process-meeting"

describe("processMeeting dry run", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("prints a plan without writing artifacts or calling providers", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-dry-run-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1",
      title: "Planning",
      durationMs: 45_000,
      localPath: meetingPath,
      speakers: [],
    }))

    const reports: string[] = []
    let transcribeCalls = 0

    await processMeeting({
      meetingPath,
      dryRun: true,
      writeDryRunReport: (text) => reports.push(text),
      runCommand: async () => { throw new Error("should not run shell commands") },
      transcriptionProvider: {
        async transcribe() {
          transcribeCalls++
          return { speakers: [], segments: [] }
        },
      },
      socialAnalysisProvider: { async analyzeClip() { throw new Error("should not analyze") } },
      llmProvider: { async complete() { throw new Error("should not call llm") } },
    })

    expect(transcribeCalls).toBe(0)
    expect(await Bun.file(join(meetingPath, "analysis", "processing-log.jsonl")).exists()).toBe(false)
    expect(reports).toHaveLength(1)
    expect(reports[0]).toContain("Dry run: m1")
    expect(reports[0]).toContain("extract_audio: run")
    expect(reports[0]).toContain("transcribe: run")
    expect(reports[0]).toContain("social:")
  })

  test("uses transcript clip count when transcript artifact exists", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-dry-run-transcript-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await mkdir(join(meetingPath, "analysis"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: "Planning", localPath: meetingPath, speakers: [] }))
    await Bun.write(join(meetingPath, "analysis", "transcript.normalized.json"), JSON.stringify({
      speakers: [{ id: "speaker_a", label: "A" }],
      segments: [{ id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 8000, text: "Hello" }],
    }))

    const reports: string[] = []
    await processMeeting({
      meetingPath,
      from: "social",
      dryRun: true,
      writeDryRunReport: (text) => reports.push(text),
      runCommand: async () => {},
      transcriptionProvider: { async transcribe() { return { speakers: [], segments: [] } } },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
      llmProvider: { async complete() { return { text: "" } } },
    })

    expect(reports[0]).toContain("transcribe: skip")
    expect(reports[0]).toContain("social: 1 clips (transcript)")
  })
})
