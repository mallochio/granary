import type { GranaryExtension } from "../extension-api/extension-registry"
import { createOpenRouterLlmProvider } from "../providers/llm/openrouter-llm-provider"
import { createOpenRouterVisionLlmProvider } from "../providers/llm/openrouter-vision-llm-provider"
import { createMistralVoxtralTranscriptionProvider } from "../providers/transcription/mistral-voxtral-transcription-provider"
import demoExtension from "./demo"
import interhumanExtension, { createInterhumanExtension } from "./interhuman"

export function createBuiltInExtensions(input: {
  interhumanApiKey?: string
  openRouterApiKey?: string
  openRouterModel?: string
  openRouterVisionModel?: string
  mistralApiKey?: string
  mistralTranscriptionModel?: string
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
      registry.registerVisionLlmProvider("openrouter", createOpenRouterVisionLlmProvider({
        apiKey,
        model: input.openRouterVisionModel,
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
