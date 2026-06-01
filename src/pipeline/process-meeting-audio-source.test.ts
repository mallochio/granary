import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { processMeeting } from "./process-meeting"

describe("processMeeting audio-only meetings", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("transcribes original audio and skips video social analysis", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-audio-only-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.wav"), "audio")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1",
      title: "Audio Planning",
      status: "imported",
      media: { kind: "audio", originalPath: "media/original.wav" },
      localPath: meetingPath,
      speakers: []
    }))

    const commands: string[][] = []
    let transcribedPath = ""
    let analyzeCalls = 0

    await processMeeting({
      meetingPath,
      runCommand: async (command) => { commands.push(command) },
      transcriptionProvider: {
        async transcribe(path) {
          transcribedPath = path
          return { speakers: [], segments: [{ id: "t1", speakerId: "speaker_a", startMs: 0, endMs: 1000, text: "Audio hello" }] }
        }
      },
      socialAnalysisProvider: { async analyzeClip() { analyzeCalls++; return { signals: [] } } },
      llmProvider: { async complete() { return { text: "Audio notes" } } },
    })

    expect(transcribedPath).toBe(join(meetingPath, "media", "original.wav"))
    expect(commands.some(command => command.includes("-vn"))).toBe(false)
    expect(analyzeCalls).toBe(0)
    expect(await Bun.file(join(meetingPath, "analysis", "notes.md")).text()).toBe("Audio notes")

    const logEntries = (await Bun.file(join(meetingPath, "analysis", "processing-log.jsonl")).text()).trim().split("\n").map((line) => JSON.parse(line))
    const segmenting = logEntries.find((e: { stage: string; status: string }) => e.stage === "segmenting_video" && e.status === "completed")
    const analyzing = logEntries.find((e: { stage: string; status: string }) => e.stage === "analyzing_social" && e.status === "completed")
    expect(segmenting).toMatchObject({ skipped: true, reason: "audio_only" })
    expect(analyzing).toMatchObject({ skipped: true, reason: "audio_only" })
  })
})
