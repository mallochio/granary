import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { processMeeting } from "./process-meeting"

describe("processMeeting audio extraction", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("extracts audio with ffmpeg before transcription", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-audio-command-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: "Planning", status: "imported", sourceMediaPath: "source.mp4", localPath: meetingPath, createdAt: "now", updatedAt: "now", speakers: [] }))
    const commands: string[][] = []

    await processMeeting({
      meetingPath,
      runCommand: async (command) => { commands.push(command) },
      transcriptionProvider: { async transcribe() { return { speakers: [], segments: [] } } },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
      llmProvider: { async complete() { return { text: "Notes" } } },
    })

    expect(commands[0]).toEqual(["ffmpeg", "-y", "-i", join(meetingPath, "media", "original.mp4"), "-vn", "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1", join(meetingPath, "media", "audio.wav")])
  })
})
