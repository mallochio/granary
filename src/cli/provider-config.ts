import type { GranaryConfig } from "../config/granary-config"

export type ProviderConfig = {
  transcriptionProviderId: string
  llmProviderId: string
  openRouterApiKey?: string
  openRouterModel?: string
  mistralApiKey?: string
  mistralTranscriptionModel?: string
}

export function resolveProviderConfig(env: Record<string, string | undefined>, config: GranaryConfig = {}): ProviderConfig {
  const openRouterApiKey = env.OPENROUTER_API_KEY
  const llmProviderId = env.GRANARY_LLM_PROVIDER ?? config.llm?.provider ?? (openRouterApiKey ? "openrouter" : "demo")

  return {
    transcriptionProviderId: env.GRANARY_TRANSCRIPTION_PROVIDER ?? config.transcription?.provider ?? (env.MISTRAL_API_KEY || openRouterApiKey ? "mistral" : "demo"),
    llmProviderId,
    openRouterApiKey,
    openRouterModel: env.OPENROUTER_MODEL ?? config.llm?.model,
    mistralApiKey: env.MISTRAL_API_KEY,
    mistralTranscriptionModel: env.MISTRAL_TRANSCRIPTION_MODEL,
  }
}
