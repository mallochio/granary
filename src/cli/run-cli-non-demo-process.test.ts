import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { createExtensionRegistry } from "../extension-api/extension-registry"
import { FileMeetingStore } from "../storage/file-meeting-store"
import { runCli } from "./run-cli"

describe("runCli non-demo process", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("uses selected registry providers when --demo is omitted", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-non-demo-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    await store.importMedia(mediaPath, { id: "m1", title: "Planning" })
    const registry = createExtensionRegistry()
    await registry.load((granary) => {
      granary.registerTranscriptionProvider("tx", { async transcribe() { return { speakers: [], segments: [{ id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 3000, text: "Real transcript" }] } } })
      granary.registerSocialAnalysisProvider("social", { async analyzeClip() { return { signals: [] } } })
      granary.registerLlmProvider("llm", { async complete() { return { text: "Real notes" } } })
    })

    const result = await runCli(["process", "m1"], {
      granaryHome: tempDir,
      runCommand: async () => {},
      registry,
      providerConfig: { transcriptionProviderId: "tx", socialProviderId: "social", llmProviderId: "llm" },
    })

    expect(result.exitCode).toBe(0)
    expect(await Bun.file(join(tempDir, "meetings", "m1", "analysis", "notes.md")).text()).toBe("Real notes")
  })
})
