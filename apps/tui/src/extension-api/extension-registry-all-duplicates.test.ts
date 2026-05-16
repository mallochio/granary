import { describe, expect, test } from "bun:test"

import { createExtensionRegistry } from "./extension-registry"

describe("extension registry duplicate ids", () => {
  test("rejects duplicate transcription llm and command ids", async () => {
    const registry = createExtensionRegistry()
    await registry.load((granary) => {
      granary.registerTranscriptionProvider("x", { async transcribe() { return { speakers: [], segments: [] } } })
      granary.registerLlmProvider("x", { async complete() { return { text: "" } } })
      granary.registerCommand("x", { async run() { return { exitCode: 0 } } })
    })

    await expect(registry.load((granary) => granary.registerTranscriptionProvider("x", { async transcribe() { return { speakers: [], segments: [] } } }))).rejects.toThrow("transcription provider")
    await expect(registry.load((granary) => granary.registerLlmProvider("x", { async complete() { return { text: "" } } }))).rejects.toThrow("llm provider")
    await expect(registry.load((granary) => granary.registerCommand("x", { async run() { return { exitCode: 0 } } }))).rejects.toThrow("command")
  })
})
