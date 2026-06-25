import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { createDemoVisionLlmProvider } from "../providers/llm/demo-vision-llm-provider"
import { processMeeting } from "./process-meeting"

describe("processMeeting frame curation", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
  })

  test("writes preview manifest and curation artifacts when curator enabled", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-frame-curator-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(
      join(meetingPath, "meeting.json"),
      JSON.stringify({ id: "m1", title: "Demo", localPath: meetingPath, speakers: [] }),
    )

    await processMeeting({
      meetingPath,
      presentationConfig: { mode: "frames_only", curator: { enabled: true } },
      visionProvider: createDemoVisionLlmProvider(),
      runCommand: async (command) => {
        const outputPath = command.at(-1)
        if (outputPath?.endsWith(".jpg")) {
          await Bun.write(outputPath, "jpeg")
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
          return { text: "# Summary\nRevenue increased [00:01]." }
        },
      },
    })

    expect(await Bun.file(join(meetingPath, "analysis", "frames.preview.manifest.json")).exists()).toBe(true)
    expect(await Bun.file(join(meetingPath, "analysis", "frames.curation.json")).exists()).toBe(true)

    const manifest = await Bun.file(join(meetingPath, "analysis", "frames.manifest.json")).json() as {
      frames: Array<{ trigger: string }>
    }
    expect(manifest.frames.some((frame) => frame.trigger === "curator" || frame.trigger === "visual_phrase")).toBe(true)
  })
})
