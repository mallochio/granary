import { homedir } from "node:os"
import { join } from "node:path"

import { DEFAULT_CHAT_SYSTEM_PROMPT } from "../pipeline/build-chat-prompt"
import { DEFAULT_CLIP_PLANNING_CONFIG } from "../pipeline/clip-planning-config"
import { DEFAULT_OPENROUTER_MODEL } from "../providers/llm/openrouter-llm-provider"
import { DEFAULT_VOXTRAL_MODEL } from "../providers/transcription/mistral-voxtral-transcription-provider"
import { DEFAULT_PRESENTATION_CONFIG, type GranaryPresentationConfig } from "./presentation-config"

export type { GranaryPresentationConfig, PresentationAnalysisMode } from "./presentation-config"

export type GranaryConfig = {
  storagePath?: string
  transcription?: {
    provider?: string
    model?: string
  }
  interhuman?: {
    maxParallelUploads?: number
    clipPaddingMs?: number
    minClipDurationMs?: number
    maxClipDurationMs?: number
    cropActiveSpeaker?: boolean
    tileConfidenceThreshold?: number
    tileSampleFps?: number
    cropPaddingPx?: number
  }
  llm?: {
    provider?: string
    model?: string
    systemPrompt?: string
  }
  social?: {
    enabled?: boolean
  }
  presentation?: GranaryPresentationConfig
  daemon?: {
    calendarIcsUrl?: string
    leadMinutes?: number
    autoRecord?: "off" | "prompt" | "on"
    autoProcess?: boolean
    captureVideo?: boolean
    pollIntervalMs?: number
    agendaHorizonHours?: number
  }
}

export function defaultGranaryConfig(granaryHome: string): Required<GranaryConfig> {
  return {
    storagePath: join(granaryHome, "meetings"),
    transcription: { provider: "mistral", model: DEFAULT_VOXTRAL_MODEL },
    interhuman: {
      maxParallelUploads: 2,
      clipPaddingMs: DEFAULT_CLIP_PLANNING_CONFIG.paddingMs,
      minClipDurationMs: DEFAULT_CLIP_PLANNING_CONFIG.minDurationMs,
      maxClipDurationMs: DEFAULT_CLIP_PLANNING_CONFIG.maxDurationMs,
      cropActiveSpeaker: false,
      tileConfidenceThreshold: 0.65,
      tileSampleFps: 1,
      cropPaddingPx: 8,
    },
    llm: { provider: "openrouter", model: DEFAULT_OPENROUTER_MODEL, systemPrompt: DEFAULT_CHAT_SYSTEM_PROMPT },
    social: { enabled: true },
    presentation: DEFAULT_PRESENTATION_CONFIG,
    daemon: {
      calendarIcsUrl: "",
      leadMinutes: 2,
      autoRecord: "prompt" as const,
      autoProcess: true,
      captureVideo: false,
      pollIntervalMs: 60_000,
      agendaHorizonHours: 24,
    },
  }
}

export function resolveGranaryHome(env: Record<string, string | undefined>): string {
  return env.GRANARY_HOME ?? join(homedir(), ".granary")
}

export async function loadGranaryConfig(granaryHome: string): Promise<GranaryConfig> {
  const path = join(granaryHome, "config.json")
  try {
    return await Bun.file(path).json() as GranaryConfig
  } catch {
    return {}
  }
}

export async function saveGranaryConfig(granaryHome: string, config: GranaryConfig): Promise<void> {
  const path = join(granaryHome, "config.json")
  await Bun.write(path, JSON.stringify(config, null, 2))
}

export function getConfigValue(config: GranaryConfig, key: string): unknown {
  const parts = key.split(".")
  let current: unknown = config
  for (const part of parts) {
    if (current == null || typeof current !== "object") return undefined
    current = (current as Record<string, unknown>)[part]
  }
  return current
}

export function setConfigValue(config: GranaryConfig, key: string, value: string): GranaryConfig {
  const parts = key.split(".")
  const next = { ...config } as Record<string, unknown>
  let cursor: Record<string, unknown> = next
  for (let index = 0; index < parts.length - 1; index++) {
    const part = parts[index]
    const existing = cursor[part]
    cursor[part] = typeof existing === "object" && existing != null ? { ...(existing as Record<string, unknown>) } : {}
    cursor = cursor[part] as Record<string, unknown>
  }
  const last = parts[parts.length - 1]
  let parsed: unknown = value
  if (value === "true") parsed = true
  else if (value === "false") parsed = false
  else if (Number.isFinite(Number(value))) parsed = Number(value)
  cursor[last] = parsed
  return next as GranaryConfig
}
