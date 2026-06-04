import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import type { MeetingTimelineEvent } from "../domain/timeline"
import { processMeeting } from "./process-meeting"

describe("processMeeting visual frames", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
  })

  test("extracts frames and enriches notes for video meetings", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-visual-frames-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(
      join(meetingPath, "meeting.json"),
      JSON.stringify({ id: "m1", title: "Demo", localPath: meetingPath, speakers: [] }),
    )

    const commands: string[][] = []

    await processMeeting({
      meetingPath,
      runCommand: async (command) => {
        commands.push(command)
        if (command.at(-1)?.endsWith(".jpg")) {
          const outputPath = command.at(-1); if (outputPath) await Bun.write(outputPath, "jpeg")
        }
      },
      transcriptionProvider: {
        async transcribe() {
          return {
            speakers: [{ id: "speaker_a", label: "Speaker A", source: "diarization" }],
            segments: [
              {
                id: "t1",
                speakerId: "speaker_a",
                startMs: 1500,
                endMs: 6000,
                text: "As you can see on this slide, revenue is up.",
              },
            ],
          }
        },
      },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
      llmProvider: {
        async complete() {
          return { text: "# Summary\nRevenue increased [00:01].\n\n# Decisions\nApprove forecast [00:01]." }
        },
      },
    })

    expect(commands.some((command) => command.includes("-q:v"))).toBe(true)
    expect(await Bun.file(join(meetingPath, "analysis", "frames.manifest.json")).exists()).toBe(true)

    const manifest = await Bun.file(join(meetingPath, "analysis", "frames.manifest.json")).json() as { frames: unknown[] }
    expect(manifest.frames.length).toBeGreaterThan(0)

    const notes = await Bun.file(join(meetingPath, "analysis", "notes.md")).text()
    expect(notes).toContain("frames/")

    const timeline = await Bun.file(join(meetingPath, "analysis", "timeline.json")).json() as { events: MeetingTimelineEvent[] }
    expect(timeline.events.some((event) => event.type === "visual_frame")).toBe(true)
  })
})
