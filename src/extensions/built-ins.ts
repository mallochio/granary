import type { GranaryExtension } from "../extension-api/extension-registry"
import demoExtension from "./demo"
import interhumanExtension, { createInterhumanExtension } from "./interhuman"
import { createOpenRouterLlmProvider } from "../providers/llm/openrouter-llm-provider"
import { createMistralVoxtralTranscriptionProvider } from "../providers/transcription/mistral-voxtral-transcription-provider"
import { createDeepgramTranscriptionProvider } from "../providers/transcription/deepgram-transcription-provider"

export function createBuiltInExtensions(input: {
  interhumanApiKey?: string
  openRouterApiKey?: string
  openRouterModel?: string
  mistralApiKey?: string
  mistralTranscriptionModel?: string
  deepgramApiKey?: string
  fetch?: typeof fetch
  readFile?: (path: string) => Promise<any>
} = {}): GranaryExtension[] {
  const extensions: GranaryExtension[] = [demoExtension]

  extensions.push(
    input.interhumanApiKey && input.fetch && input.readFile
      ? createInterhumanExtension({ apiKey: input.interhumanApiKey, fetch: input.fetch, readFile: input.readFile })
      : interhumanExtension
  )

  if (input.openRouterApiKey) {
    extensions.push((registry) => {
      registry.registerLlmProvider("openrouter", createOpenRouterLlmProvider({
        apiKey: input.openRouterApiKey!,
        model: input.openRouterModel,
        fetch: input.fetch,
      }))
    })
  }

  if (input.mistralApiKey) {
    extensions.push((registry) => {
      registry.registerTranscriptionProvider("mistral", createMistralVoxtralTranscriptionProvider({
        apiKey: input.mistralApiKey!,
        model: input.mistralTranscriptionModel,
        fetch: input.fetch,
        readFile: input.readFile,
      }))
    })
  }

  if (input.deepgramApiKey) {
    extensions.push((registry) => {
      registry.registerTranscriptionProvider("deepgram", createDeepgramTranscriptionProvider({
        apiKey: input.deepgramApiKey!,
        fetch: input.fetch,
      }))
    })
  }

  return extensions
}

export const builtInExtensions: GranaryExtension[] = createBuiltInExtensions()
