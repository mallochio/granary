import { describe, expect, test } from "bun:test"

import { resolveProviderConfig } from "./provider-config"

describe("resolveProviderConfig", () => {
  test("resolves non-demo process providers from environment", () => {
    const config = resolveProviderConfig({
      GRANARY_TRANSCRIPTION_PROVIDER: "mock-transcription",
      GRANARY_SOCIAL_PROVIDER: "interhuman",
      GRANARY_LLM_PROVIDER: "mock-llm",
      INTERHUMAN_API_KEY: "key",
      OPENROUTER_API_KEY: "or-key",
      OPENROUTER_MODEL: "model",
      ASSEMBLYAI_API_KEY: "aai-key",
    })

    expect(config).toEqual({
      transcriptionProviderId: "mock-transcription",
      socialProviderId: "interhuman",
      llmProviderId: "mock-llm",
      interhumanApiKey: "key",
      openRouterApiKey: "or-key",
      openRouterModel: "model",
      assemblyAiApiKey: "aai-key",
    })
  })
})
