import type { ExtensionRegistry } from "../extension-api/extension-registry"
import { getExtensionApiVersion } from "../extension-api/version"

export function listRegisteredProviders(registry: ExtensionRegistry): {
  apiVersion: number
  transcription: string[]
  llm: string[]
  commands: string[]
} {
  return {
    apiVersion: getExtensionApiVersion().version,
    transcription: [...registry.transcriptionProviders.keys()],
    llm: [...registry.llmProviders.keys()],
    commands: [...registry.commands.keys()],
  }
}
