import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { processMeeting } from "./process-meeting"

describe("processMeeting speaker clips", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("creates speaker clip commands from transcript segments before social analysis", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-speaker-clip-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: "Planning", status: "imported", sourceMediaPath: "source.mp4", localPath: meetingPath, createdAt: "now", updatedAt: "now", speakers: [] }))
    const commands: string[][] = []
    const analyzedClips: string[] = []

    await processMeeting({
      meetingPath,
      runCommand: async (command) => { commands.push(command) },
      transcriptionProvider: { async transcribe() { return { speakers: [], segments: [{ id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 4000, text: "Hello" }] } } },
      socialAnalysisProvider: { async analyzeClip(clipPath) { analyzedClips.push(clipPath); return { signals: [] } } },
      llmProvider: { async complete() { return { text: "Notes" } } },
    })

    expect(commands.some((command) => command.includes(join(meetingPath, "analysis", "clips", "speaker_a_000000000_000006000.mp4")))).toBe(true)
    expect(analyzedClips).toEqual([join(meetingPath, "analysis", "clips", "speaker_a_000000000_000006000.mp4")])
  })
})
