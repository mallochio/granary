import type { ExtensionRegistry } from "../extension-api/extension-registry"
import { getExtensionApiVersion } from "../extension-api/version"

export function listRegisteredProviders(registry: ExtensionRegistry): {
  apiVersion: number
  transcription: string[]
  social: string[]
  llm: string[]
  vision: string[]
  commands: string[]
} {
  return {
    apiVersion: getExtensionApiVersion().version,
    transcription: [...registry.transcriptionProviders.keys()],
    social: [...registry.socialAnalysisProviders.keys()],
    llm: [...registry.llmProviders.keys()],
    vision: [...registry.visionLlmProviders.keys()],
    commands: [...registry.commands.keys()],
  }
}
