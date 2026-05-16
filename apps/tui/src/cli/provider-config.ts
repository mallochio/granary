export type ProviderConfig = {
  transcriptionProviderId: string
  socialProviderId: string
  llmProviderId: string
  interhumanApiKey?: string
}

export function resolveProviderConfig(env: Record<string, string | undefined>): ProviderConfig {
  return {
    transcriptionProviderId: env.GRANARY_TRANSCRIPTION_PROVIDER ?? "demo",
    socialProviderId: env.GRANARY_SOCIAL_PROVIDER ?? "demo",
    llmProviderId: env.GRANARY_LLM_PROVIDER ?? "demo",
    interhumanApiKey: env.INTERHUMAN_API_KEY,
  }
}
