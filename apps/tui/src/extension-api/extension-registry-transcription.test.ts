import { describe, expect, test } from "bun:test"

import { createExtensionRegistry } from "./extension-registry"

describe("extension registry transcription providers", () => {
  test("registers transcription providers", async () => {
    const registry = createExtensionRegistry()

    await registry.load((granary) => {
      granary.registerTranscriptionProvider("mistral", {
        async transcribe() {
          return { speakers: [], segments: [] }
        },
      })
    })

    expect(registry.transcriptionProviders.get("mistral")).toBeDefined()
  })
})
