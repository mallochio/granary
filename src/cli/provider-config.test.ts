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
      MISTRAL_TRANSCRIPTION_MODEL: "voxtral-mini-transcribe-3",
    })

    expect(config).toEqual({
      transcriptionProviderId: "mistral",
      socialProviderId: "interhuman",
      llmProviderId: "openrouter",
      visionProviderId: "demo",
      interhumanApiKey: "key",
      openRouterApiKey: "or-key",
      openRouterModel: "model",
      openRouterVisionModel: "google/gemini-2.5-flash-preview",
      mistralApiKey: "mistral-key",
      mistralTranscriptionModel: "voxtral-mini-transcribe-3",
    })
  })

  test("uses OpenRouter for chat when an OpenRouter key is configured", () => {
    const config = resolveProviderConfig({ OPENROUTER_API_KEY: "or-key" })

    expect(config.llmProviderId).toBe("openrouter")
  })

  test("uses configured LLM provider and model when env does not override them", () => {
    const config = resolveProviderConfig({ OPENROUTER_API_KEY: "or-key" }, {
      llm: { provider: "openrouter", model: "openai/gpt-4o-mini" },
    })

    expect(config.llmProviderId).toBe("openrouter")
    expect(config.openRouterModel).toBe("openai/gpt-4o-mini")
  })

  test("enables vision provider when curator is enabled in frames_only mode", () => {
    const config = resolveProviderConfig({ OPENROUTER_API_KEY: "or-key" }, {
      presentation: { mode: "frames_only", curator: { enabled: true }, vision: { provider: "openrouter" } },
    })

    expect(config.visionProviderId).toBe("openrouter")
  })

  test("env model overrides configured LLM model", () => {
    const config = resolveProviderConfig({ OPENROUTER_MODEL: "anthropic/claude-3.5-sonnet" }, {
      llm: { model: "openai/gpt-4o-mini" },
    })

    expect(config.openRouterModel).toBe("anthropic/claude-3.5-sonnet")
  })
})
