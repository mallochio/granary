import { join } from "node:path"

import { loadGranaryConfig } from "../config/granary-config"
import type { ExtensionHost } from "../extension-api/extension-host"
import type { ExtensionRegistry } from "../extension-api/extension-registry"
import type { MeetingMemoryStore } from "../memory/memory-store"
import { DEFAULT_CLIP_PLANNING_CONFIG } from "../pipeline/clip-planning-config"
import { processMeeting } from "../pipeline/process-meeting"
import { createDemoVisionLlmProvider } from "../providers/llm/demo-vision-llm-provider"
import { parseProcessArgs } from "./parse-process-args"
import { resolveProcessProviders } from "./process-providers"
import type { ProviderConfig } from "./provider-config"

type RunCliOptions = {
  granaryHome: string
  runCommand?: (command: string[]) => Promise<void>
  registry?: ExtensionRegistry
  extensionHost?: ExtensionHost
  providerConfig?: ProviderConfig
  memoryStore?: MeetingMemoryStore
}

export async function runCli(args: string[], options: RunCliOptions): Promise<{ exitCode: number }> {
  const parsed = parseProcessArgs(args)
  if (!parsed) return { exitCode: 1 }

  const meetingPath = join(options.granaryHome, "meetings", parsed.meetingId)

  const fileConfig = await loadGranaryConfig(options.granaryHome)
  const clipPlanning = {
    ...DEFAULT_CLIP_PLANNING_CONFIG,
    paddingMs: fileConfig.interhuman?.clipPaddingMs ?? DEFAULT_CLIP_PLANNING_CONFIG.paddingMs,
    minDurationMs: fileConfig.interhuman?.minClipDurationMs ?? DEFAULT_CLIP_PLANNING_CONFIG.minClipDurationMs,
    maxClipDurationMs: fileConfig.interhuman?.maxClipDurationMs ?? DEFAULT_CLIP_PLANNING_CONFIG.maxClipDurationMs,
  }

  if (parsed.dryRun) {
    await processMeeting({
      meetingPath,
      from: parsed.from,
      dryRun: true,
      clipPlanning,
      socialEnabled: fileConfig.social?.enabled ?? true,
      presentationConfig: fileConfig.presentation,
      memoryStore: options.memoryStore,
      runCommand: async () => {},
      transcriptionProvider: { async transcribe() { return { speakers: [], segments: [] } } },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
      llmProvider: { async complete() { return { text: "" } } },
    })
    return { exitCode: 0 }
  }

  const providers = parsed.demo || !options.registry || !options.providerConfig
    ? demoProviders()
    : resolveProcessProviders(options.registry, options.providerConfig)

  await processMeeting({
    meetingPath,
    granaryHome: options.granaryHome,
    from: parsed.from,
    clipPlanning,
    socialEnabled: fileConfig.social?.enabled ?? true,
    presentationConfig: fileConfig.presentation,
    maxParallelSocialUploads: fileConfig.interhuman?.maxParallelUploads ?? 2,
    notesSystemPrompt: fileConfig.llm?.systemPrompt,
    activeSpeakerCrop: {
      enabled: fileConfig.interhuman?.cropActiveSpeaker ?? false,
      confidenceThreshold: fileConfig.interhuman?.tileConfidenceThreshold ?? 0.65,
      cropPaddingPx: fileConfig.interhuman?.cropPaddingPx ?? 8,
      tileSampleFps: fileConfig.interhuman?.tileSampleFps ?? 1,
    },
    runCommand: options.runCommand ?? (async () => {}),
    memoryStore: options.memoryStore,
    extensionHost: options.extensionHost,
    ...providers,
  })
  return { exitCode: 0 }
}

function demoProviders() {
  return {
    transcriptionProvider: {
      async transcribe() {
        return {
          speakers: [{ id: "speaker_a", label: "Speaker A", source: "diarization" }],
          segments: [{ id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 3000, text: "Demo transcript" }],
        }
      },
    },
    socialAnalysisProvider: {
      async analyzeClip() {
        return { signals: [{ signal: "engagement", startMs: 0, endMs: 1000, probability: "high" as const }] }
      },
    },
    llmProvider: { async complete() { return { text: "Demo summary" } } },
    visionProvider: createDemoVisionLlmProvider(),
  }
}
