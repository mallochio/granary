/** Structured output from multimodal presentation / deck analysis. */
export type PresentationSlideAnalysis = {
  slideIndex: number
  frameId: string
  startMs: number
  endMs?: number
  title?: string
  summary: string
  chartDescriptions?: string[]
  keyMetrics?: string[]
  rawText?: string
}

export type PresentationAnalysis = {
  meetingId: string
  segmentId: string
  startMs: number
  endMs: number
  slideCount: number
  deckSummary: string
  slides: PresentationSlideAnalysis[]
  memoryContextUsed?: Array<{ meetingId: string; kind: string; excerpt: string }>
  model: string
  analyzedAt: string
}

export type PresentationSegment = {
  id: string
  startMs: number
  endMs: number
  detection: "transcript_cues" | "monologue" | "screen_share_heuristic" | "manual"
  confidence: number
  frameIds: string[]
}
