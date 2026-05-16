import { describe, expect, test } from "bun:test"

import { resolveProviderConfig } from "./provider-config"

describe("resolveProviderConfig", () => {
  test("resolves non-demo process providers from environment", () => {
    const config = resolveProviderConfig({
      GRANARY_TRANSCRIPTION_PROVIDER: "mock-transcription",
      GRANARY_SOCIAL_PROVIDER: "interhuman",
      GRANARY_LLM_PROVIDER: "mock-llm",
      INTERHUMAN_API_KEY: "key",
    })

    expect(config).toEqual({
      transcriptionProviderId: "mock-transcription",
      socialProviderId: "interhuman",
      llmProviderId: "mock-llm",
      interhumanApiKey: "key",
    })
  })
})
