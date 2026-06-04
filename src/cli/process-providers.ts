import type { ExtensionRegistry, LlmProvider, SocialAnalysisProvider, TranscriptionProvider, VisionLlmProvider } from "../extension-api/extension-registry"
import type { ProviderConfig } from "./provider-config"

export function resolveProcessProviders(registry: ExtensionRegistry, config: ProviderConfig): {
  transcriptionProvider: TranscriptionProvider
  socialAnalysisProvider: SocialAnalysisProvider
  llmProvider: LlmProvider
  visionProvider?: VisionLlmProvider
} {
  const transcriptionProvider = registry.transcriptionProviders.get(config.transcriptionProviderId)
  const socialAnalysisProvider = registry.socialAnalysisProviders.get(config.socialProviderId)
  const llmProvider = registry.llmProviders.get(config.llmProviderId)
  const visionProvider = registry.visionLlmProviders.get(config.visionProviderId)

  if (!transcriptionProvider) throw new Error(`Unknown transcription provider: ${config.transcriptionProviderId}`)
  if (!socialAnalysisProvider) throw new Error(`Unknown social provider: ${config.socialProviderId}`)
  if (!llmProvider) throw new Error(`Unknown llm provider: ${config.llmProviderId}`)

  return {
    transcriptionProvider,
    socialAnalysisProvider,
    llmProvider,
    visionProvider: visionProvider ?? registry.visionLlmProviders.get("demo"),
  }
}
