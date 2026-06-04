import type { PresentationAnalysis, PresentationSlideAnalysis } from "../domain/presentation"

export function parsePresentationAnalysis(text: string, fallback: {
  meetingId: string
  segmentId: string
  startMs: number
  endMs: number
  model: string
}): PresentationAnalysis {
  const jsonText = extractJsonBlock(text)
  try {
    const parsed = JSON.parse(jsonText) as Partial<PresentationAnalysis>
    return normalizePresentationAnalysis(parsed, fallback)
  } catch {
    return {
      meetingId: fallback.meetingId,
      segmentId: fallback.segmentId,
      startMs: fallback.startMs,
      endMs: fallback.endMs,
      slideCount: 0,
      deckSummary: text.trim().slice(0, 2000) || "Vision model returned unstructured text.",
      slides: [],
      model: fallback.model,
      analyzedAt: new Date().toISOString(),
    }
  }
}

function extractJsonBlock(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fenced) return fenced[1].trim()
  const start = text.indexOf("{")
  const end = text.lastIndexOf("}")
  if (start >= 0 && end > start) return text.slice(start, end + 1)
  return text
}

function normalizePresentationAnalysis(
  parsed: Partial<PresentationAnalysis>,
  fallback: { meetingId: string; segmentId: string; startMs: number; endMs: number; model: string },
): PresentationAnalysis {
  const slides = (parsed.slides ?? []).map((slide, index) => normalizeSlide(slide, index))
  return {
    meetingId: parsed.meetingId ?? fallback.meetingId,
    segmentId: parsed.segmentId ?? fallback.segmentId,
    startMs: parsed.startMs ?? fallback.startMs,
    endMs: parsed.endMs ?? fallback.endMs,
    slideCount: parsed.slideCount ?? slides.length,
    deckSummary: parsed.deckSummary ?? "No deck summary returned.",
    slides,
    memoryContextUsed: parsed.memoryContextUsed,
    model: parsed.model ?? fallback.model,
    analyzedAt: parsed.analyzedAt ?? new Date().toISOString(),
  }
}

function normalizeSlide(slide: Partial<PresentationSlideAnalysis>, index: number): PresentationSlideAnalysis {
  return {
    slideIndex: slide.slideIndex ?? index,
    frameId: slide.frameId ?? `slide_${index}`,
    startMs: slide.startMs ?? 0,
    endMs: slide.endMs,
    title: slide.title,
    summary: slide.summary ?? "",
    chartDescriptions: slide.chartDescriptions,
    keyMetrics: slide.keyMetrics,
    rawText: slide.rawText,
  }
}
