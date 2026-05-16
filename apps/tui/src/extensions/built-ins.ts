import type { GranaryExtension } from "../extension-api/extension-registry"
import demoExtension from "./demo"
import interhumanExtension, { createInterhumanExtension } from "./interhuman"
import { createOpenRouterLlmProvider } from "../providers/llm/openrouter-llm-provider"
import { createAssemblyAiTranscriptionProvider } from "../providers/transcription/assemblyai-transcription-provider"

export function createBuiltInExtensions(input: {
  interhumanApiKey?: string
  openRouterApiKey?: string
  openRouterModel?: string
  assemblyAiApiKey?: string
  fetch?: typeof fetch
  readFile?: (path: string) => Promise<any>
  assemblyAiPollIntervalMs?: number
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
        fetch: input.fetch
      }) as any)
    })
  }

  if (input.assemblyAiApiKey) {
    extensions.push((registry) => {
      registry.registerTranscriptionProvider("assemblyai", createAssemblyAiTranscriptionProvider({
        apiKey: input.assemblyAiApiKey!,
        fetch: input.fetch,
        readFile: input.readFile,
        pollIntervalMs: input.assemblyAiPollIntervalMs
      }) as any)
    })
  }

  return extensions
}

export const builtInExtensions: GranaryExtension[] = createBuiltInExtensions()
