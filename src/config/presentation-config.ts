/**
 * Presentation / deck visual analysis (multimodal LLM).
 * Wired in upcoming pipeline phases; safe defaults keep cloud vision off.
 */

export type PresentationAnalysisMode = "off" | "frames_only" | "deck" | "deck_with_memory"

export type PresentationVisionProviderId = "openrouter" | "google" | "demo"

export type GranaryPresentationConfig = {
  /** Master switch and depth of visual analysis. */
  mode?: PresentationAnalysisMode
  /** Provider for multimodal slide/deck analysis (separate from text notes LLM). */
  vision?: {
    provider?: PresentationVisionProviderId
    /** OpenRouter model id, e.g. google/gemini-2.5-flash-preview or google/gemini-3-flash-preview */
    model?: string
    apiKeyEnv?: string
  }
  /** Detect contiguous “presentation” spans in the meeting before building a deck. */
  detection?: {
    enabled?: boolean
    minDurationMs?: number
    mergeGapMs?: number
  }
  /** Build a deduplicated slide deck from frames inside a segment. */
  deck?: {
    maxSlides?: number
    dedupeThreshold?: number
    /** When true, crop to dominant screen-share region (Meet gallery layouts). */
    preferContentCrop?: boolean
  }
  /** Pull prior meeting notes/transcripts into the vision prompt. */
  memory?: {
    enabled?: boolean
    maxSnippets?: number
    queryFrom?: "meeting_title" | "deck_summary" | "transcript_excerpt"
  }
  /** Optional vision LLM pass to refine frame timestamps from preview strips. */
  curator?: {
    enabled?: boolean
    previewIntervalMs?: number
    maxPreviewFrames?: number
    previewWidthPx?: number
    maxImagesPerRequest?: number
    includeHeuristicHints?: boolean
    /** Override vision model for curation; defaults to presentation.vision.model */
    model?: string
    /** Snap curator timestamps to nearest preview frame within this tolerance. */
    maxPreviewSnapMs?: number
  }
  /** Caps cost/latency for cloud vision calls. */
  limits?: {
    maxSlidesPerMeeting?: number
    maxImagesPerRequest?: number
    maxDeckRequests?: number
    /** Vision runs on the first N detected presentation segments (MVP default: 1). */
    maxPresentationSegmentsForVision?: number
  }
}

/** Conservative defaults: Phase 1 frame harvest only, no cloud vision. */
export const DEFAULT_PRESENTATION_CONFIG: Required<{
  mode: PresentationAnalysisMode
  vision: Required<NonNullable<GranaryPresentationConfig["vision"]>>
  detection: Required<NonNullable<GranaryPresentationConfig["detection"]>>
  deck: Required<NonNullable<GranaryPresentationConfig["deck"]>>
  memory: Required<NonNullable<GranaryPresentationConfig["memory"]>>
  curator: Required<NonNullable<GranaryPresentationConfig["curator"]>>
  limits: Required<NonNullable<GranaryPresentationConfig["limits"]>>
}> = {
  mode: "frames_only",
  vision: {
    provider: "openrouter",
    model: "google/gemini-2.5-flash-preview",
    apiKeyEnv: "OPENROUTER_API_KEY",
  },
  detection: {
    enabled: true,
    minDurationMs: 60_000,
    mergeGapMs: 15_000,
  },
  deck: {
    maxSlides: 40,
    dedupeThreshold: 0.92,
    preferContentCrop: false,
  },
  memory: {
    enabled: false,
    maxSnippets: 5,
    queryFrom: "meeting_title",
  },
  curator: {
    enabled: false,
    previewIntervalMs: 45_000,
    maxPreviewFrames: 120,
    previewWidthPx: 320,
    maxImagesPerRequest: 24,
    includeHeuristicHints: true,
    model: "",
    maxPreviewSnapMs: 15_000,
  },
  limits: {
    maxSlidesPerMeeting: 40,
    maxImagesPerRequest: 12,
    maxDeckRequests: 4,
    maxPresentationSegmentsForVision: 1,
  },
}

export type ResolvedPresentationConfig = typeof DEFAULT_PRESENTATION_CONFIG

export function resolvePresentationConfig(
  partial: GranaryPresentationConfig = {},
): ResolvedPresentationConfig {
  const mode = partial.mode ?? DEFAULT_PRESENTATION_CONFIG.mode
  const memory = { ...DEFAULT_PRESENTATION_CONFIG.memory, ...partial.memory }
  if (mode === "deck_with_memory" && partial.memory?.enabled === undefined) {
    memory.enabled = true
  }

  return {
    mode,
    vision: { ...DEFAULT_PRESENTATION_CONFIG.vision, ...partial.vision },
    detection: { ...DEFAULT_PRESENTATION_CONFIG.detection, ...partial.detection },
    deck: { ...DEFAULT_PRESENTATION_CONFIG.deck, ...partial.deck },
    memory,
    curator: { ...DEFAULT_PRESENTATION_CONFIG.curator, ...partial.curator },
    limits: { ...DEFAULT_PRESENTATION_CONFIG.limits, ...partial.limits },
  }
}
