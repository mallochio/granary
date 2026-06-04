import type { PresentationAnalysis } from "../domain/presentation"
import { formatMmSs } from "../utils/format-mm-ss"
import { frameImageFileName } from "./format-frame-id"

export function formatPresentationAnalysisForNotes(analysis: PresentationAnalysis | undefined): string {
  if (!analysis || analysis.slides.length === 0) {
    return "No multimodal presentation analysis available."
  }

  const lines = [
    `Deck summary: ${analysis.deckSummary}`,
    `Slides analyzed: ${analysis.slideCount} (model: ${analysis.model})`,
  ]

  if (analysis.memoryContextUsed && analysis.memoryContextUsed.length > 0) {
    lines.push("", "Past context used during vision analysis:")
    for (const item of analysis.memoryContextUsed) {
      lines.push(`- [${item.meetingId} / ${item.kind}] ${item.excerpt}`)
    }
  }

  lines.push("", "Per-slide vision analysis (charts and metrics are only what was visible on screen):")
  for (const slide of analysis.slides) {
    const time = formatMmSs(slide.startMs)
    lines.push(`- Slide ${slide.slideIndex + 1} @ ${time} (${slide.frameId}): ${slide.summary}`)
    if (slide.title) lines.push(`  Title: ${slide.title}`)
    if (slide.chartDescriptions?.length) {
      lines.push(`  Charts: ${slide.chartDescriptions.join("; ")}`)
    }
    if (slide.keyMetrics?.length) {
      lines.push(`  Metrics: ${slide.keyMetrics.join("; ")}`)
    }
    lines.push(`  Embed: ![${slide.title ?? slide.summary}](frames/${frameImageFileName(slide.frameId)})`)
  }

  return lines.join("\n")
}

