import type { PresentationAnalysis } from "../../domain/presentation"
import type { VisionCompletionInput, VisionLlmProvider } from "../../extension-api/extension-registry"

export function createDemoVisionLlmProvider(): VisionLlmProvider {
  return {
    async completeWithImages(input: VisionCompletionInput) {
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
