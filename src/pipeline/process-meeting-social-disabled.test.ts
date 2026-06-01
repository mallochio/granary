import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { processMeeting } from "./process-meeting"

describe("processMeeting social disabled", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("skips interhuman pipeline when socialEnabled is false", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-social-disabled-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1", title: "Video without social", status: "imported",
      media: { kind: "video", originalPath: "media/original.mp4" },
      localPath: meetingPath, speakers: [],
    }))
    let analyzeCalls = 0
    await processMeeting({
      meetingPath, socialEnabled: false, runCommand: async () => {},
      transcriptionProvider: { async transcribe() { return { speakers: [], segments: [{ id: "t1", speakerId: "speaker_a", startMs: 0, endMs: 1000, text: "Hello" }] } } },
      socialAnalysisProvider: { async analyzeClip() { analyzeCalls++; return { signals: [] } } },
      llmProvider: { async complete() { return { text: "Notes without social" } } },
    })
    expect(analyzeCalls).toBe(0)
    const logEntries = (await Bun.file(join(meetingPath, "analysis", "processing-log.jsonl")).text()).trim().split("\n").map((line) => JSON.parse(line))
    const segmenting = logEntries.find((e: { stage: string; status: string }) => e.stage === "segmenting_video" && e.status === "completed")
    const analyzing = logEntries.find((e: { stage: string; status: string }) => e.stage === "analyzing_social" && e.status === "completed")
    expect(segmenting).toMatchObject({ skipped: true, reason: "social_disabled" })
    expect(analyzing).toMatchObject({ skipped: true, reason: "social_disabled" })
  })
})
