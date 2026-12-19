import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { processMeeting } from "./process-meeting"

describe("processMeeting resume", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("skips transcribe when --from transcript and transcript exists", async () => {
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
      from: "transcript",
      runCommand: async () => {},
      transcriptionProvider: { async transcribe() { transcribeCalls++; return { speakers: [], segments: [] } } },
      llmProvider: { async complete() { return { text: "# Summary\nok" } } },
    })

    expect(transcribeCalls).toBe(0)
    const transcript = await Bun.file(join(meetingPath, "analysis", "transcript.normalized.json")).json()
    expect(transcript.segments[0].text).toBe("Cached")
  })

  test("regenerates notes for a meeting with legacy social and frame artifacts", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-resume-legacy-"))
    const meetingPath = join(tempDir, "m1")
    const analysisPath = join(meetingPath, "analysis")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await mkdir(analysisPath, { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "media", "audio.wav"), "audio")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1", title: "Planning", status: "processed", localPath: meetingPath, speakers: [], socialAnalysisPartial: true,
    }))
    await Bun.write(join(analysisPath, "transcript.normalized.json"), JSON.stringify({
      speakers: [{ id: "speaker_a", label: "A", source: "diarization" }],
      segments: [{ id: "t1", speakerId: "speaker_a", startMs: 5000, endMs: 9000, text: "Cached" }],
    }))
    await Bun.write(join(analysisPath, "social.normalized.json"), JSON.stringify({ signals: [{ id: "s1", signal: "hesitation" }] }))
    await Bun.write(join(analysisPath, "frames.manifest.json"), JSON.stringify({ meetingId: "m1", frames: [] }))
    await Bun.write(join(analysisPath, "timeline.json"), JSON.stringify({
      meetingId: "m1",
      events: [
        { id: "t1", type: "transcript", startMs: 5000, endMs: 9000, speakerId: "speaker_a", text: "Cached", linkedSignalIds: ["s1"] },
        { id: "s1", type: "social_signal", startMs: 5000, endMs: 9000, signal: "hesitation" },
        { id: "f1", type: "visual_frame", startMs: 6000, frameId: "f_00_06_000", framePath: "frames/f_00_06_000.jpg" },
      ],
    }))

    let prompt = ""
    await processMeeting({
      meetingPath,
      from: "notes",
      runCommand: async () => { throw new Error("should not run shell commands") },
      transcriptionProvider: { async transcribe() { throw new Error("should not transcribe") } },
      llmProvider: { async complete(input) { prompt = input.prompt; return { text: "# Summary\nok" } } },
    })

    expect(prompt).toContain("Cached")
    expect(prompt).not.toContain("hesitation")
    const timeline = await Bun.file(join(analysisPath, "timeline.json")).json() as { events: Array<{ type: string }> }
    expect(timeline.events.map((event) => event.type)).toEqual(["transcript", "note"])
    expect((await Bun.file(join(meetingPath, "meeting.json")).json() as { status: string }).status).toBe("processed")
  })
})
