import { describe, expect, test } from "bun:test"

import { createExtensionRegistry } from "../extension-api/extension-registry"
import { resolveProcessProviders } from "./process-providers"

describe("resolveProcessProviders", () => {
  test("selects process providers from the extension registry", async () => {
    const registry = createExtensionRegistry()
    const transcriptionProvider = { async transcribe() { return { speakers: [], segments: [] } } }
    const llmProvider = { async complete() { return { text: "Notes" } } }
    await registry.load((granary) => {
      granary.registerTranscriptionProvider("tx", transcriptionProvider)
      granary.registerLlmProvider("llm", llmProvider)
    })

    const providers = resolveProcessProviders(registry, {
      transcriptionProviderId: "tx",
      llmProviderId: "llm",
    })

    expect(providers).toEqual({ transcriptionProvider, llmProvider })
  })
})
