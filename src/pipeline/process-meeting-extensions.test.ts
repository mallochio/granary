import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { createExtensionHost } from "../extension-api/extension-host"
import { processMeeting } from "./process-meeting"

describe("processMeeting extensions", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
  })

  test("emits meeting.processed on success", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-ext-process-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.wav"), "audio")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1", title: "T", status: "imported", sourceMediaPath: "x", localPath: meetingPath,
      createdAt: "now", updatedAt: "now", speakers: [],
      media: { kind: "audio", originalPath: "media/original.wav" },
    }))

    const host = createExtensionHost()
    const stages: string[] = []
    await host.load(async (api) => {
      api.on?.("meeting.processing.stage", async (event) => {
        if (event.name === "meeting.processing.stage") stages.push(event.stage)
      })
      api.registerExporter?.("log", {
        async export() {
          stages.push("exported")
        },
      })
    })

    await processMeeting({
      meetingPath,
      extensionHost: host,
      runCommand: async () => {},
      transcriptionProvider: { async transcribe() { return { speakers: [], segments: [{ id: "t1", speakerId: "speaker_a", startMs: 0, endMs: 2000, text: "Hi" }] } } },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
      llmProvider: { async complete() { return { text: "## Summary\nDone" } } },
    })

    expect(stages).toContain("transcribing")
    expect(stages).toContain("exported")
  })
})
