import { describe, expect, test } from "bun:test"

import { resolveProviderConfig } from "./provider-config"

describe("resolveProviderConfig", () => {
  test("resolves non-demo process providers from environment", () => {
    const config = resolveProviderConfig({
      GRANARY_TRANSCRIPTION_PROVIDER: "mistral",
      GRANARY_SOCIAL_PROVIDER: "interhuman",
      GRANARY_LLM_PROVIDER: "openrouter",
      INTERHUMAN_API_KEY: "key",
      OPENROUTER_API_KEY: "or-key",
      OPENROUTER_MODEL: "model",
      MISTRAL_API_KEY: "mistral-key",
      MISTRAL_TRANSCRIPTION_MODEL: "voxtral-mini-latest",
    })

    expect(config).toEqual({
      transcriptionProviderId: "mistral",
      socialProviderId: "interhuman",
      llmProviderId: "openrouter",
      interhumanApiKey: "key",
      openRouterApiKey: "or-key",
      openRouterModel: "model",
      mistralApiKey: "mistral-key",
      mistralTranscriptionModel: "voxtral-mini-latest",
    })
  })
})
