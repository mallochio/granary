import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { processMeeting } from "./process-meeting"

describe("processMeeting resume", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("skips transcribe when --from social and transcript exists", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-resume-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await mkdir(join(meetingPath, "analysis"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1", title: "Planning", status: "imported", sourceMediaPath: "x.mp4", localPath: meetingPath, createdAt: "now", updatedAt: "now", speakers: [],
    }))
    await Bun.write(join(meetingPath, "analysis", "transcript.normalized.json"), JSON.stringify({
      speakers: [{ id: "speaker_a", label: "A", source: "diarization" }],
      segments: [{ id: "t1", speakerId: "speaker_a", startMs: 5000, endMs: 9000, text: "Cached" }],
    }))

    let transcribeCalls = 0
    await processMeeting({
      meetingPath,
      from: "social",
      runCommand: async () => {},
      transcriptionProvider: { async transcribe() { transcribeCalls++; return { speakers: [], segments: [] } } },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
      llmProvider: { async complete() { return { text: "# Summary\nok" } } },
      clipPlanning: { mergeGapMs: 750, paddingMs: 0, minDurationMs: 0, maxClipDurationMs: 120_000 },
    })

    expect(transcribeCalls).toBe(0)
    const transcript = await Bun.file(join(meetingPath, "analysis", "transcript.normalized.json")).json()
    expect(transcript.segments[0].text).toBe("Cached")
  })
})
