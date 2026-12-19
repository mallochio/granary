import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { processMeeting } from "./process-meeting"

describe("processMeeting audio-only meetings", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("transcribes original audio without extracting it", async () => {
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

    await processMeeting({
      meetingPath,
      runCommand: async (command) => { commands.push(command) },
      transcriptionProvider: {
        async transcribe(path) {
          transcribedPath = path
          return { speakers: [], segments: [{ id: "t1", speakerId: "speaker_a", startMs: 0, endMs: 1000, text: "Audio hello" }] }
        }
      },
      llmProvider: { async complete() { return { text: "Audio notes" } } },
    })

    expect(transcribedPath).toBe(join(meetingPath, "media", "original.wav"))
    expect(commands.some(command => command.includes("-vn"))).toBe(false)
    expect(await Bun.file(join(meetingPath, "analysis", "notes.md")).text()).toBe("Audio notes")

    const logEntries = (await Bun.file(join(meetingPath, "analysis", "processing-log.jsonl")).text()).trim().split("\n").map((line) => JSON.parse(line))
    const extracting = logEntries.find((e: { stage: string; status: string }) => e.stage === "extracting_audio" && e.status === "completed")
    expect(extracting).toMatchObject({ skipped: true })
  })
})
