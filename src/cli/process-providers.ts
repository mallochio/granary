import type { ExtensionRegistry, LlmProvider, TranscriptionProvider } from "../extension-api/extension-registry"
import type { ProviderConfig } from "./provider-config"

export function resolveProcessProviders(registry: ExtensionRegistry, config: ProviderConfig): {
  transcriptionProvider: TranscriptionProvider
  llmProvider: LlmProvider
} {
  const transcriptionProvider = registry.transcriptionProviders.get(config.transcriptionProviderId)
  const llmProvider = registry.llmProviders.get(config.llmProviderId)

  if (!transcriptionProvider) throw new Error(`Unknown transcription provider: ${config.transcriptionProviderId}`)
  if (!llmProvider) throw new Error(`Unknown llm provider: ${config.llmProviderId}`)

  return {
    transcriptionProvider,
    llmProvider,
  }
}
