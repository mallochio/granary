import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { createDemoVisionLlmProvider } from "../providers/llm/demo-vision-llm-provider"
import { processPresentationStages } from "./process-presentation-stages"

describe("processPresentationStages", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
  })

  test("runs deck pipeline with demo vision provider", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-pres-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "analysis", "frames"), { recursive: true })

    const manifest = {
      meetingId: "m1",
      extractedAt: new Date().toISOString(),
      frames: [
        {
          id: "f_00_01_500",
          startMs: 1500,
          path: "frames/f_00_01_500.jpg",
          trigger: "visual_phrase" as const,
          caption: "Slide",
        },
      ],
    }
    await Bun.write(join(meetingPath, "analysis", "frames", "f_00_01_500.jpg"), "jpeg")
    await Bun.write(join(meetingPath, "analysis", "frames.manifest.json"), JSON.stringify(manifest))

    const stages: string[] = []

    const analysis = await processPresentationStages({
      meetingPath,
      meetingId: "m1",
      meetingTitle: "Deck Review",
      from: "scratch",
      transcript: {
        speakers: [{ id: "a", label: "A" }],
        segments: [
          {
            id: "t1",
            speakerId: "a",
            startMs: 1500,
            endMs: 90_000,
            text: "As you can see on this slide, here is the forecast.",
          },
        ],
      },
      durationMs: 120_000,
      visualFramesManifest: manifest,
      presentationConfig: { mode: "deck_with_memory", memory: { enabled: false } },
      visionProvider: createDemoVisionLlmProvider(),
      runCommand: async (command) => {
        const output = command.at(-1)
        if (output?.endsWith(".raw")) {
          await Bun.write(output, new Uint8Array(64).fill(128))
        }
      },
      setStage: (stage) => {
        stages.push(stage)
      },
      logStage: async () => {},
    })

    expect(stages).toContain("detecting_presentation")
    expect(stages).toContain("analyzing_presentation_vision")
    expect(analysis?.slideCount).toBeGreaterThan(0)
    expect(await Bun.file(join(meetingPath, "analysis", "presentation.analysis.json")).exists()).toBe(true)
  })
})
