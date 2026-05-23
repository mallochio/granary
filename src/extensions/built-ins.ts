import type { GranaryExtension } from "../extension-api/extension-registry"
import { createOpenRouterLlmProvider } from "../providers/llm/openrouter-llm-provider"
import { createDeepgramTranscriptionProvider } from "../providers/transcription/deepgram-transcription-provider"
import { createMistralVoxtralTranscriptionProvider } from "../providers/transcription/mistral-voxtral-transcription-provider"
import demoExtension from "./demo"
import interhumanExtension, { createInterhumanExtension } from "./interhuman"

export function createBuiltInExtensions(input: {
  interhumanApiKey?: string
  openRouterApiKey?: string
  openRouterModel?: string
  mistralApiKey?: string
  mistralTranscriptionModel?: string
  deepgramApiKey?: string
  fetch?: typeof fetch
  readFile?: (path: string) => Promise<Blob>
} = {}): GranaryExtension[] {
  const extensions: GranaryExtension[] = [demoExtension]

  extensions.push(
    input.interhumanApiKey && input.fetch && input.readFile
      ? createInterhumanExtension({ apiKey: input.interhumanApiKey, fetch: input.fetch, readFile: input.readFile })
      : interhumanExtension
  )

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

  if (input.mistralApiKey) {
    const apiKey = input.mistralApiKey
    extensions.push((registry) => {
      registry.registerTranscriptionProvider("mistral", createMistralVoxtralTranscriptionProvider({
        apiKey,
        model: input.mistralTranscriptionModel,
        fetch: input.fetch,
        readFile: input.readFile,
      }))
    })
  }

  if (input.deepgramApiKey) {
    const apiKey = input.deepgramApiKey
    extensions.push((registry) => {
      registry.registerTranscriptionProvider("deepgram", createDeepgramTranscriptionProvider({
        apiKey,
        fetch: input.fetch,
      }))
    })
  }

  return extensions
}

export const builtInExtensions: GranaryExtension[] = createBuiltInExtensions()
