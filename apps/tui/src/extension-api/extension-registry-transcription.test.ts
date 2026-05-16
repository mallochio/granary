import { describe, expect, test } from "bun:test"

import { createExtensionRegistry } from "./extension-registry"

describe("extension registry", () => {
  test("lets an extension register a transcription provider by id", async () => {
    const registry = createExtensionRegistry()

    await registry.load(async (granary) => {
      granary.registerTranscriptionProvider("assemblyai", {
        async transcribe() {
          return { speakers: [], segments: [] }
        },
      })
    })

    expect(registry.transcriptionProviders.get("assemblyai")).toBeDefined()
  })
})
