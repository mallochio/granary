import { join } from "node:path"

import { resolvePresentationConfig } from "../config/presentation-config"
import type { GranaryPresentationConfig } from "../config/presentation-config"
import type { PresentationAnalysis } from "../domain/presentation"
import type { PresentationSegmentsFile } from "../domain/presentation-deck"
import type { SpeakerTranscript } from "../domain/transcript"
import type { VisualFramesManifest } from "../domain/visual-frame"
import type { VisionLlmProvider } from "../extension-api/extension-registry"
import type { MeetingMemoryStore } from "../memory/memory-store"
import { analyzePresentationVision } from "./analyze-presentation-vision"
import { buildPresentationDeck } from "./build-presentation-deck"
import { detectPresentationSegments } from "./detect-presentation-segments"
import {
  presentationAnalysisPath,
  presentationDeckPath,
  presentationSegmentsPath,
} from "./presentation-artifacts"
import { fileExists, shouldRunPresentationPipeline, shouldRunPresentationVision } from "./process-stage-artifacts"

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
  if (!shouldRunPresentationPipeline(config.mode)) {
    await input.logStage("detecting_presentation", "completed", { skipped: true, mode: config.mode })
    return loadPresentationAnalysis(input.meetingPath)
  }

  const manifest = input.visualFramesManifest ?? await loadFramesManifest(input.meetingPath)
  if (!manifest || manifest.frames.length === 0) {
    await input.logStage("detecting_presentation", "completed", { skipped: true, reason: "no_frames" })
    return undefined
  }

  input.setStage("detecting_presentation")
  await input.logStage("detecting_presentation", "started")

  const segments = detectPresentationSegments({
    transcript: input.transcript,
    frames: manifest,
    durationMs: input.durationMs,
    config,
  })

  const segmentsFile: PresentationSegmentsFile = {
    meetingId: input.meetingId,
    segments,
  }
  await Bun.write(presentationSegmentsPath(input.meetingPath), JSON.stringify(segmentsFile, null, 2))
  await input.logStage("detecting_presentation", "completed", { segmentCount: segments.length })

  if (segments.length === 0) {
    return undefined
  }

  input.setStage("building_presentation_deck")
  await input.logStage("building_presentation_deck", "started")

  const deck = await buildPresentationDeck({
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

  if (!shouldRunPresentationVision(config.mode) || !input.visionProvider) {
    await input.logStage("analyzing_presentation_vision", "completed", {
      skipped: true,
      reason: input.visionProvider ? "mode" : "no_vision_provider",
    })
    return undefined
  }

  const hasAnalysis = await fileExists(presentationAnalysisPath(input.meetingPath))
  if (hasAnalysis && input.from !== "scratch" && input.from !== "social") {
    await input.logStage("analyzing_presentation_vision", "completed", { skipped: true, reason: "artifact_exists" })
    return loadPresentationAnalysis(input.meetingPath)
  }

  input.setStage("analyzing_presentation_vision")
  await input.logStage("analyzing_presentation_vision", "started")

  const primary = segments[0]
  const excerpt = input.transcript.segments
    .filter((segment) => segment.startMs >= primary.startMs && segment.startMs <= primary.endMs)
    .map((segment) => segment.text)
    .join(" ")
    .slice(0, 1200)

  const analysis = await analyzePresentationVision({
    meetingId: input.meetingId,
    meetingPath: input.meetingPath,
    meetingTitle: input.meetingTitle,
    deck,
    segmentId: primary.id,
    segmentStartMs: primary.startMs,
    segmentEndMs: primary.endMs,
    config,
    visionProvider: input.visionProvider,
    memoryStore: input.memoryStore,
    transcriptExcerpt: excerpt,
  })

  await Bun.write(presentationAnalysisPath(input.meetingPath), JSON.stringify(analysis, null, 2))
  await input.logStage("analyzing_presentation_vision", "completed", {
    slideCount: analysis.slideCount,
    model: analysis.model,
  })

  return analysis
}

async function loadFramesManifest(meetingPath: string): Promise<VisualFramesManifest | undefined> {
  const path = join(meetingPath, "analysis", "frames.manifest.json")
  const file = Bun.file(path)
  if (!(await file.exists())) return undefined
  return file.json() as Promise<VisualFramesManifest>
}

async function loadPresentationAnalysis(meetingPath: string): Promise<PresentationAnalysis | undefined> {
  const path = presentationAnalysisPath(meetingPath)
  const file = Bun.file(path)
  if (!(await file.exists())) return undefined
  return file.json() as Promise<PresentationAnalysis>
}
