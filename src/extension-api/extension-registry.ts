import type { RawSocialSignal } from "../domain/social-signal"
import type { SpeakerTranscript } from "../domain/transcript"
import type { MeetingEventHandler, MeetingEventName, MeetingExporter } from "./meeting-events"

export type SocialAnalysisResult = {
  signals: RawSocialSignal[]
  requestId?: string
  quality?: {
    score?: number
    dimensions?: Record<string, number>
    timeline?: Array<{
      startMs: number
      endMs: number
      values: Record<string, number>
    }>
  }
  raw?: unknown
}

export type SocialAnalysisProvider = {
  analyzeClip(path: string): Promise<SocialAnalysisResult>
}

export type TranscribeOptions = {
  /** Names and terms the recording likely contains, such as the meeting title and attendee names. */
  contextBias?: string[]
}

export type TranscriptionProvider = {
  transcribe(path: string, options?: TranscribeOptions): Promise<SpeakerTranscript>
}

export type LlmCompletionInput = {
  prompt: string
  system?: string
  temperature?: number
  maxTokens?: number
  /** Ask for JSON matching this schema. Providers without support may ignore it, so callers must still parse plain text. */
  jsonSchema?: { name: string; schema: Record<string, unknown> }
}

export type LlmCompletionResult = {
  text: string
  raw?: unknown
}

export type LlmProvider = {
  complete(input: LlmCompletionInput): Promise<LlmCompletionResult>
}

export type VisionImageInput = {
  path: string
  mimeType?: "image/jpeg" | "image/png" | "image/webp"
  label?: string
}

export type VisionCompletionInput = {
  prompt: string
  system?: string
  images: VisionImageInput[]
  temperature?: number
  maxTokens?: number
}

export type VisionLlmProvider = {
  completeWithImages(input: VisionCompletionInput): Promise<LlmCompletionResult>
}

export type GranaryCommand = {
  run(): Promise<{ exitCode: number }>
}

export type GranaryExtensionAPI = {
  registerSocialAnalysisProvider(id: string, provider: SocialAnalysisProvider): void
  registerTranscriptionProvider(id: string, provider: TranscriptionProvider): void
  registerLlmProvider(id: string, provider: LlmProvider): void
  registerVisionLlmProvider(id: string, provider: VisionLlmProvider): void
  registerCommand(id: string, command: GranaryCommand): void
  on?(event: MeetingEventName, handler: MeetingEventHandler): void
  registerExporter?(id: string, exporter: MeetingExporter): void
  getApiVersion?: () => number
}

export type GranaryExtension = (granary: GranaryExtensionAPI) => void | Promise<void>

export type ExtensionRegistry = {
  socialAnalysisProviders: Map<string, SocialAnalysisProvider>
  transcriptionProviders: Map<string, TranscriptionProvider>
  llmProviders: Map<string, LlmProvider>
  visionLlmProviders: Map<string, VisionLlmProvider>
  commands: Map<string, GranaryCommand>
  load(extension: GranaryExtension): Promise<void>
}

export function createExtensionRegistry(): ExtensionRegistry {
  const socialAnalysisProviders = new Map<string, SocialAnalysisProvider>()
  const transcriptionProviders = new Map<string, TranscriptionProvider>()
  const llmProviders = new Map<string, LlmProvider>()
  const visionLlmProviders = new Map<string, VisionLlmProvider>()
  const commands = new Map<string, GranaryCommand>()

  return {
    socialAnalysisProviders,
    transcriptionProviders,
    llmProviders,
    visionLlmProviders,
    commands,
    async load(extension) {
      await extension({
        registerSocialAnalysisProvider(id, provider) {
          if (socialAnalysisProviders.has(id)) {
            throw new Error(`social analysis provider "${id}" is already registered`)
          }
          socialAnalysisProviders.set(id, provider)
        },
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
        registerVisionLlmProvider(id, provider) {
          if (visionLlmProviders.has(id)) {
            throw new Error(`vision llm provider "${id}" is already registered`)
          }
          visionLlmProviders.set(id, provider)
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
