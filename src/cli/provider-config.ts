import type { GranaryConfig } from "../config/granary-config"

export type ProviderConfig = {
  transcriptionProviderId: string
  socialProviderId: string
  llmProviderId: string
  interhumanApiKey?: string
  openRouterApiKey?: string
  openRouterModel?: string
  mistralApiKey?: string
  mistralTranscriptionModel?: string
  deepgramApiKey?: string
}

export function resolveProviderConfig(env: Record<string, string | undefined>, config: GranaryConfig = {}): ProviderConfig {
  return {
    transcriptionProviderId: env.GRANARY_TRANSCRIPTION_PROVIDER ?? config.transcription?.provider ?? "demo",
    socialProviderId: env.GRANARY_SOCIAL_PROVIDER ?? "demo",
    llmProviderId: env.GRANARY_LLM_PROVIDER ?? config.llm?.provider ?? (env.OPENROUTER_API_KEY ? "openrouter" : "demo"),
    interhumanApiKey: env.INTERHUMAN_API_KEY,
    openRouterApiKey: env.OPENROUTER_API_KEY,
    openRouterModel: env.OPENROUTER_MODEL ?? config.llm?.model,
    mistralApiKey: env.MISTRAL_API_KEY,
    mistralTranscriptionModel: env.MISTRAL_TRANSCRIPTION_MODEL,
    deepgramApiKey: env.DEEPGRAM_API_KEY,
  }
}
