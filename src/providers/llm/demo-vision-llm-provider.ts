import type { FrameCuration } from "../../domain/frame-curation"
import type { PresentationAnalysis } from "../../domain/presentation"
import type { VisionCompletionInput, VisionLlmProvider } from "../../extension-api/extension-registry"
import { FRAME_CURATION_SYSTEM_PROMPT } from "../../pipeline/parse-frame-curation"

export function createDemoVisionLlmProvider(): VisionLlmProvider {
  return {
    async completeWithImages(input: VisionCompletionInput) {
      if (input.system === FRAME_CURATION_SYSTEM_PROMPT) {
        return { text: JSON.stringify(buildDemoFrameCuration(input), null, 2) }
      }

      const slideCount = input.images.length
      const analysis: PresentationAnalysis = {
        meetingId: "demo",
        segmentId: "pres_1",
        startMs: 0,
        endMs: 60_000,
        slideCount,
        deckSummary: `Demo vision analysis of ${slideCount} slide(s). Charts and metrics are illustrative only.`,
        slides: input.images.map((image, index) => ({
          slideIndex: index,
          frameId: image.label?.match(/f_\d{2}_\d{2}_\d{3}/)?.[0] ?? `slide_${index}`,
          startMs: index * 5000,
          title: `Slide ${index + 1}`,
          summary: `Demo summary for ${image.label ?? `slide ${index + 1}`}.`,
          chartDescriptions: slideCount > 0 ? ["Demo chart trend line"] : undefined,
          keyMetrics: slideCount > 0 ? ["Demo metric: 42%"] : undefined,
        })),
        model: "demo",
        analyzedAt: new Date().toISOString(),
      }

      return { text: JSON.stringify(analysis, null, 2), raw: analysis }
    },
  }
}

function buildDemoFrameCuration(input: VisionCompletionInput): FrameCuration {
  const selected = input.images.slice(0, Math.min(3, input.images.length)).map((image, index) => {
    const idMatch = image.label?.match(/p_\d{2}_\d{2}_\d{3}/)
    const startMatch = image.label?.match(/@ (\d{2}:\d{2})/)
    const startMs = startMatch ? parseMmSs(startMatch[1]) : index * 45_000

    return {
      startMs,
      source: "curator" as const,
      previewFrameId: idMatch?.[0],
      reason: `Demo curated slide change ${index + 1}`,
    }
  })

  return {
    meetingId: "demo",
    model: "demo",
    curatedAt: new Date().toISOString(),
    previewFrameCount: input.images.length,
    selected,
    droppedHeuristicCount: 0,
  }
}

function parseMmSs(value: string): number {
  const [minutes, seconds] = value.split(":").map(Number)
  return (minutes * 60 + seconds) * 1000
}
