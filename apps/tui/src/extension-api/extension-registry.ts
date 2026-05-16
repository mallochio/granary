export type SocialAnalysisProvider = {
  analyzeClip(): Promise<{ signals: unknown[] }>
}

export type TranscriptionProvider = {
  transcribe(): Promise<{ speakers: unknown[]; segments: unknown[] }>
}

export type LlmProvider = {
  complete(): Promise<{ text: string }>
}

export type GranaryCommand = {
  run(): Promise<{ exitCode: number }>
}

export type GranaryExtensionAPI = {
  registerSocialAnalysisProvider(id: string, provider: SocialAnalysisProvider): void
  registerTranscriptionProvider(id: string, provider: TranscriptionProvider): void
  registerLlmProvider(id: string, provider: LlmProvider): void
  registerCommand(id: string, command: GranaryCommand): void
}

export type GranaryExtension = (granary: GranaryExtensionAPI) => void | Promise<void>

export type ExtensionRegistry = {
  socialAnalysisProviders: Map<string, SocialAnalysisProvider>
  transcriptionProviders: Map<string, TranscriptionProvider>
  llmProviders: Map<string, LlmProvider>
  commands: Map<string, GranaryCommand>
  load(extension: GranaryExtension): Promise<void>
}

export function createExtensionRegistry(): ExtensionRegistry {
  const socialAnalysisProviders = new Map<string, SocialAnalysisProvider>()
  const transcriptionProviders = new Map<string, TranscriptionProvider>()
  const llmProviders = new Map<string, LlmProvider>()
  const commands = new Map<string, GranaryCommand>()

  return {
    socialAnalysisProviders,
    transcriptionProviders,
    llmProviders,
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
          transcriptionProviders.set(id, provider)
        },
        registerLlmProvider(id, provider) {
          llmProviders.set(id, provider)
        },
        registerCommand(id, command) {
          commands.set(id, command)
        },
      })
    },
  }
}
