import type { SpeakerTranscript } from "../domain/transcript"
import type { MeetingEventHandler, MeetingEventName, MeetingExporter } from "./meeting-events"

export type TranscriptionProvider = {
  transcribe(path: string): Promise<SpeakerTranscript>
}

export type LlmCompletionInput = {
  prompt: string
  system?: string
  temperature?: number
  maxTokens?: number
}

export type LlmCompletionResult = {
  text: string
  raw?: unknown
}

export type LlmProvider = {
  complete(input: LlmCompletionInput): Promise<LlmCompletionResult>
}

export type GranaryCommand = {
  run(): Promise<{ exitCode: number }>
}

export type GranaryExtensionAPI = {
  registerTranscriptionProvider(id: string, provider: TranscriptionProvider): void
  registerLlmProvider(id: string, provider: LlmProvider): void
  registerCommand(id: string, command: GranaryCommand): void
  on?(event: MeetingEventName, handler: MeetingEventHandler): void
  registerExporter?(id: string, exporter: MeetingExporter): void
  getApiVersion?: () => number
}

export type GranaryExtension = (granary: GranaryExtensionAPI) => void | Promise<void>

export type ExtensionRegistry = {
  transcriptionProviders: Map<string, TranscriptionProvider>
  llmProviders: Map<string, LlmProvider>
  commands: Map<string, GranaryCommand>
  load(extension: GranaryExtension): Promise<void>
}

export function createExtensionRegistry(): ExtensionRegistry {
  const transcriptionProviders = new Map<string, TranscriptionProvider>()
  const llmProviders = new Map<string, LlmProvider>()
  const commands = new Map<string, GranaryCommand>()

  return {
    transcriptionProviders,
    llmProviders,
    commands,
    async load(extension) {
      await extension({
        registerTranscriptionProvider(id, provider) {
          if (transcriptionProviders.has(id)) {
            throw new Error(`transcription provider "${id}" is already registered`)
          }
          transcriptionProviders.set(id, provider)
        },
        registerLlmProvider(id, provider) {
          if (llmProviders.has(id)) {
            throw new Error(`llm provider "${id}" is already registered`)
          }
          llmProviders.set(id, provider)
        },
        registerCommand(id, command) {
          if (commands.has(id)) {
            throw new Error(`command "${id}" is already registered`)
          }
          commands.set(id, command)
        },
      })
    },
  }
}
