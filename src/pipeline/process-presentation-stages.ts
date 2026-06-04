import { resolvePresentationConfig } from "../config/presentation-config"
import type { GranaryPresentationConfig } from "../config/presentation-config"
import type { PresentationAnalysis, PresentationSegment } from "../domain/presentation"
import type { PresentationDeck } from "../domain/presentation-deck"
import type { SpeakerTranscript } from "../domain/transcript"
import type { VisualFramesManifest } from "../domain/visual-frame"
import type { VisionLlmProvider } from "../extension-api/extension-registry"
import type { MeetingMemoryStore } from "../memory/memory-store"
import {
  loadPresentationAnalysis,
  loadPresentationDeck,
  loadPresentationSegments,
  loadVisualFramesManifest,
} from "./analysis-artifacts"
import { analyzePresentationVision } from "./analyze-presentation-vision"
import { buildPresentationDeck } from "./build-presentation-deck"
import { detectPresentationSegments } from "./detect-presentation-segments"
import {
  presentationAnalysisPath,
  presentationDeckPath,
  presentationSegmentsPath,
} from "./presentation-artifacts"
import {
  fileExists,
  shouldRunPresentationAnalysis,
  shouldRunPresentationDeck,
  shouldRunPresentationDetect,
  shouldRunPresentationVision,
} from "./process-stage-artifacts"

export async function processPresentationStages(input: {
  meetingPath: string
  meetingId: string
  meetingTitle: string
  from: import("../cli/parse-process-args").ProcessFromStage
  transcript: SpeakerTranscript
  durationMs?: number
  visualFramesManifest?: VisualFramesManifest
  presentationConfig?: GranaryPresentationConfig
  visionProvider?: VisionLlmProvider
  memoryStore?: MeetingMemoryStore
  runCommand(command: string[]): Promise<void>
  setStage: (stage: string) => void
  logStage: (stage: string, status: "started" | "completed" | "failed", details?: Record<string, unknown>) => Promise<void>
}): Promise<PresentationAnalysis | undefined> {
  const config = resolvePresentationConfig(input.presentationConfig)
  if (!shouldRunPresentationAnalysis(config.mode)) {
    await input.logStage("detecting_presentation", "completed", { skipped: true, mode: config.mode })
    return loadPresentationAnalysis(input.meetingPath)
  }

  const manifest = input.visualFramesManifest ?? await loadVisualFramesManifest(input.meetingPath)
  if (!manifest || manifest.frames.length === 0) {
    await input.logStage("detecting_presentation", "completed", { skipped: true, reason: "no_frames" })
    return undefined
  }

  const hasSegments = await fileExists(presentationSegmentsPath(input.meetingPath))
  const hasDeck = await fileExists(presentationDeckPath(input.meetingPath))
  const hasAnalysis = await fileExists(presentationAnalysisPath(input.meetingPath))

  let segments: PresentationSegment[]

  if (shouldRunPresentationDetect(input.from, hasSegments, config.mode)) {
    input.setStage("detecting_presentation")
    await input.logStage("detecting_presentation", "started")

    segments = detectPresentationSegments({
      transcript: input.transcript,
      frames: manifest,
      durationMs: input.durationMs,
      config,
    })

    await Bun.write(
      presentationSegmentsPath(input.meetingPath),
      JSON.stringify({ meetingId: input.meetingId, segments }, null, 2),
    )
    await input.logStage("detecting_presentation", "completed", { segmentCount: segments.length })
  } else {
    const existing = await loadPresentationSegments(input.meetingPath)
    segments = existing?.segments ?? []
    await input.logStage("detecting_presentation", "completed", { skipped: true, segmentCount: segments.length })
  }

  if (segments.length === 0) {
    return undefined
  }

  let deck: PresentationDeck

  if (shouldRunPresentationDeck(input.from, hasDeck, config.mode)) {
    input.setStage("building_presentation_deck")
    await input.logStage("building_presentation_deck", "started")

    deck = await buildPresentationDeck({
      meetingId: input.meetingId,
      meetingPath: input.meetingPath,
      segments,
      frames: manifest,
      config,
      runCommand: input.runCommand,
    })
    await Bun.write(presentationDeckPath(input.meetingPath), JSON.stringify(deck, null, 2))
    await input.logStage("building_presentation_deck", "completed", {
      slideCount: deck.segments.reduce((count, segment) => count + segment.slides.length, 0),
    })
  } else {
    deck = (await loadPresentationDeck(input.meetingPath)) ?? {
      meetingId: input.meetingId,
      builtAt: new Date().toISOString(),
      segments: [],
    }
    await input.logStage("building_presentation_deck", "completed", {
      skipped: true,
      slideCount: deck.segments.reduce((count, segment) => count + segment.slides.length, 0),
    })
  }

  if (
    !shouldRunPresentationVision(input.from, hasAnalysis, config.mode, Boolean(input.visionProvider))
  ) {
    await input.logStage("analyzing_presentation_vision", "completed", {
      skipped: true,
      reason: input.visionProvider ? (hasAnalysis ? "artifact_exists" : "mode") : "no_vision_provider",
    })
    return loadPresentationAnalysis(input.meetingPath)
  }

  const visionProvider = input.visionProvider
  if (!visionProvider) {
    await input.logStage("analyzing_presentation_vision", "completed", {
      skipped: true,
      reason: "no_vision_provider",
    })
    return loadPresentationAnalysis(input.meetingPath)
  }

  input.setStage("analyzing_presentation_vision")
  await input.logStage("analyzing_presentation_vision", "started")

  const segmentsForVision = segments.slice(0, config.limits.maxPresentationSegmentsForVision)
  let analysis: PresentationAnalysis | undefined

  for (const segment of segmentsForVision) {
    const excerpt = input.transcript.segments
      .filter((row) => row.startMs >= segment.startMs && row.startMs <= segment.endMs)
      .map((row) => row.text)
      .join(" ")
      .slice(0, 1200)

    analysis = await analyzePresentationVision({
      meetingId: input.meetingId,
      meetingPath: input.meetingPath,
      meetingTitle: input.meetingTitle,
      deck,
      segmentId: segment.id,
      segmentStartMs: segment.startMs,
      segmentEndMs: segment.endMs,
      config,
      visionProvider,
      memoryStore: input.memoryStore,
      transcriptExcerpt: excerpt,
    })
  }

  if (!analysis) {
    await input.logStage("analyzing_presentation_vision", "completed", { skipped: true, reason: "no_segments" })
    return undefined
  }

  await Bun.write(presentationAnalysisPath(input.meetingPath), JSON.stringify(analysis, null, 2))
  await input.logStage("analyzing_presentation_vision", "completed", {
    slideCount: analysis.slideCount,
    model: analysis.model,
    segmentsAnalyzed: segmentsForVision.length,
  })

  return analysis
}
