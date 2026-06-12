import type { GranaryConfig } from "../config/granary-config"
import { resolvePresentationConfig } from "../config/presentation-config"

export type ProviderConfig = {
  transcriptionProviderId: string
  socialProviderId: string
  llmProviderId: string
  visionProviderId: string
  interhumanApiKey?: string
  openRouterApiKey?: string
  openRouterModel?: string
  openRouterVisionModel?: string
  mistralApiKey?: string
  mistralTranscriptionModel?: string
}

export function resolveProviderConfig(env: Record<string, string | undefined>, config: GranaryConfig = {}): ProviderConfig {
  const presentation = resolvePresentationConfig(config.presentation)

  const openRouterApiKey = env.OPENROUTER_API_KEY
  const llmProviderId = env.GRANARY_LLM_PROVIDER ?? config.llm?.provider ?? (openRouterApiKey ? "openrouter" : "demo")

  let visionProviderId = "demo"
  const needsVision =
    presentation.mode === "deck"
    || presentation.mode === "deck_with_memory"
    || presentation.curator.enabled
  if (needsVision) {
    const configured = presentation.vision.provider
    if (configured === "openrouter" && openRouterApiKey) {
      visionProviderId = "openrouter"
    } else if (configured === "demo") {
      visionProviderId = "demo"
    }
  }

  return {
    transcriptionProviderId: env.GRANARY_TRANSCRIPTION_PROVIDER ?? config.transcription?.provider ?? (env.MISTRAL_API_KEY || openRouterApiKey ? "mistral" : "demo"),
    socialProviderId: env.GRANARY_SOCIAL_PROVIDER ?? "demo",
    llmProviderId,
    visionProviderId,
    interhumanApiKey: env.INTERHUMAN_API_KEY,
    openRouterApiKey,
    openRouterModel: env.OPENROUTER_MODEL ?? config.llm?.model,
    openRouterVisionModel: env.OPENROUTER_VISION_MODEL ?? config.presentation?.vision?.model ?? presentation.vision.model,
    mistralApiKey: env.MISTRAL_API_KEY,
    mistralTranscriptionModel: env.MISTRAL_TRANSCRIPTION_MODEL,
  }
}
