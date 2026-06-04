import { join } from "node:path"

import type { ResolvedPresentationConfig } from "../config/presentation-config"
import type { PresentationAnalysis } from "../domain/presentation"
import type { PresentationDeck, PresentationDeckSlide } from "../domain/presentation-deck"
import type { VisionImageInput, VisionLlmProvider } from "../extension-api/extension-registry"
import { hybridMemorySearch } from "../memory/hybrid-search"
import type { MeetingMemoryStore } from "../memory/memory-store"
import { parsePresentationAnalysis } from "./parse-presentation-analysis"

const VISION_SYSTEM = `You are Granary's presentation analyst. You receive meeting slide images extracted from a screen recording.

Rules:
- Describe only what is visible in the images. Do not invent metrics, chart values, or text that is not legible.
- Return valid JSON only (no markdown fences) matching this shape:
{
  "deckSummary": string,
  "slideCount": number,
  "slides": [
    {
      "slideIndex": number,
      "frameId": string,
      "startMs": number,
      "title": string,
      "summary": string,
      "chartDescriptions": string[],
      "keyMetrics": string[],
      "rawText": string
    }
  ]
}
- chartDescriptions: describe charts/graphs visible on that slide.
- keyMetrics: only numbers or labels clearly visible on screen.`

export async function analyzePresentationVision(input: {
  meetingId: string
  meetingPath: string
  meetingTitle: string
  deck: PresentationDeck
  segmentId: string
  segmentStartMs: number
  segmentEndMs: number
  config: ResolvedPresentationConfig
  visionProvider: VisionLlmProvider
  memoryStore?: MeetingMemoryStore
  transcriptExcerpt?: string
}): Promise<PresentationAnalysis> {
  const slides = input.deck.segments.find((segment) => segment.segmentId === input.segmentId)?.slides
    ?? input.deck.segments.flatMap((segment) => segment.slides)

  const capped = slides.slice(0, input.config.limits.maxSlidesPerMeeting)
  const batches = chunkSlides(capped, input.config.limits.maxImagesPerRequest)
  const batchLimit = Math.min(batches.length, input.config.limits.maxDeckRequests)

  let memoryContextUsed: PresentationAnalysis["memoryContextUsed"]
  let memoryBlock = ""
  if (input.config.memory.enabled && input.memoryStore) {
    const query = buildMemoryQuery(input)
    const results = await hybridMemorySearch(input.memoryStore, {
      query,
      limit: input.config.memory.maxSnippets,
    })
    memoryContextUsed = results.map((result) => ({
      meetingId: result.meetingId,
      kind: result.kind,
      excerpt: result.content.slice(0, 280),
    }))
    if (memoryContextUsed.length > 0) {
      memoryBlock = `\nRelevant past meetings (supporting context only, not ground truth for this deck):\n${memoryContextUsed
        .map((item) => `- [${item.meetingId} / ${item.kind}] ${item.excerpt}`)
        .join("\n")}\n`
    }
  }

  const combinedSlides: PresentationAnalysis["slides"] = []
  const deckSummaryParts: string[] = []

  for (let batchIndex = 0; batchIndex < batchLimit; batchIndex++) {
    const batch = batches[batchIndex]
    const images: VisionImageInput[] = batch.map((slide) => ({
      path: join(input.meetingPath, "analysis", slide.path),
      label: `Slide ${slide.slideIndex + 1} @ ${formatTime(slide.startMs)} (${slide.frameId})`,
      mimeType: "image/jpeg",
    }))

    const prompt = [
      `Meeting: ${input.meetingTitle}`,
      `Segment: ${input.segmentId} (${formatTime(input.segmentStartMs)}–${formatTime(input.segmentEndMs)})`,
      input.transcriptExcerpt ? `Transcript excerpt:\n${input.transcriptExcerpt}` : "",
      memoryBlock,
      `Analyze these ${batch.length} slide image(s). Batch ${batchIndex + 1} of ${batchLimit}.`,
      "Return JSON for the slides in this batch only.",
    ]
      .filter(Boolean)
      .join("\n\n")

    const result = await input.visionProvider.completeWithImages({
      prompt,
      system: VISION_SYSTEM,
      images,
      temperature: 0.1,
      maxTokens: 4096,
    })

    const parsed = parsePresentationAnalysis(result.text, {
      meetingId: input.meetingId,
      segmentId: input.segmentId,
      startMs: input.segmentStartMs,
      endMs: input.segmentEndMs,
      model: input.config.vision.model,
    })

    deckSummaryParts.push(parsed.deckSummary)
    combinedSlides.push(...parsed.slides)
  }

  const analysis: PresentationAnalysis = {
    meetingId: input.meetingId,
    segmentId: input.segmentId,
    startMs: input.segmentStartMs,
    endMs: input.segmentEndMs,
    slideCount: combinedSlides.length,
    deckSummary:
      deckSummaryParts.join(" ").trim()
      || `Vision analysis of ${combinedSlides.length} slide(s) in segment ${input.segmentId}.`,
    slides: combinedSlides,
    memoryContextUsed,
    model: input.config.vision.model,
    analyzedAt: new Date().toISOString(),
  }

  return analysis
}

function chunkSlides(slides: PresentationDeckSlide[], size: number): PresentationDeckSlide[][] {
  const batches: PresentationDeckSlide[][] = []
  for (let index = 0; index < slides.length; index += size) {
    batches.push(slides.slice(index, index + size))
  }
  return batches.length > 0 ? batches : [[]]
}

function buildMemoryQuery(input: {
  meetingTitle: string
  config: ResolvedPresentationConfig
  transcriptExcerpt?: string
}): string {
  switch (input.config.memory.queryFrom) {
    case "transcript_excerpt":
      return input.transcriptExcerpt?.slice(0, 500) ?? input.meetingTitle
    case "deck_summary":
      return `${input.meetingTitle} presentation slides charts`
    default:
      return input.meetingTitle
  }
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}
