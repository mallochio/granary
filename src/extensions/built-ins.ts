import type { GranaryExtension } from "../extension-api/extension-registry"
import { createOpenRouterLlmProvider } from "../providers/llm/openrouter-llm-provider"
import { createMistralVoxtralTranscriptionProvider } from "../providers/transcription/mistral-voxtral-transcription-provider"
import demoExtension from "./demo"

export function createBuiltInExtensions(input: {
  openRouterApiKey?: string
  openRouterModel?: string
  mistralApiKey?: string
  mistralTranscriptionModel?: string
  fetch?: typeof fetch
  readFile?: (path: string) => Promise<Blob>
} = {}): GranaryExtension[] {
  const extensions: GranaryExtension[] = [demoExtension]

  if (input.openRouterApiKey) {
    const apiKey = input.openRouterApiKey
    extensions.push((registry) => {
      registry.registerLlmProvider("openrouter", createOpenRouterLlmProvider({
        apiKey,
        model: input.openRouterModel,
        fetch: input.fetch,
      }))
    })
  }

  if (input.mistralApiKey || input.openRouterApiKey) {
    const apiKey = input.mistralApiKey ?? input.openRouterApiKey
    const isOpenRouter = !input.mistralApiKey
    extensions.push((registry) => {
      registry.registerTranscriptionProvider("mistral", createMistralVoxtralTranscriptionProvider({
        apiKey,
        model: input.mistralTranscriptionModel,
        fetch: input.fetch,
        readFile: input.readFile,
        isOpenRouter,
      }))
    })
  }

  return extensions
}

export const builtInExtensions: GranaryExtension[] = createBuiltInExtensions()
