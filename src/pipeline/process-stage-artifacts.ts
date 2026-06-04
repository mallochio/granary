import { join } from "node:path"

import type { ProcessFromStage } from "../cli/parse-process-args"
import type { PresentationAnalysisMode } from "../config/presentation-config"

export type StageArtifacts = {
  audioPath: string
  transcriptPath: string
  socialPath: string
  timelinePath: string
  framesManifestPath: string
  presentationSegmentsPath: string
  presentationDeckPath: string
  presentationAnalysisPath: string
  notesPath: string
  tileTracksPath: string
  speakerTileAssignmentsPath: string
  cropPlansPath: string
}

export function artifactPaths(meetingPath: string): StageArtifacts {
  const analysisPath = join(meetingPath, "analysis")
  return {
    audioPath: join(meetingPath, "media", "audio.wav"),
    transcriptPath: join(analysisPath, "transcript.normalized.json"),
    socialPath: join(analysisPath, "social.normalized.json"),
    timelinePath: join(analysisPath, "timeline.json"),
    framesManifestPath: join(analysisPath, "frames.manifest.json"),
    presentationSegmentsPath: join(analysisPath, "presentation.segments.json"),
    presentationDeckPath: join(analysisPath, "presentation.deck.json"),
    presentationAnalysisPath: join(analysisPath, "presentation.analysis.json"),
    notesPath: join(analysisPath, "notes.md"),
    tileTracksPath: join(analysisPath, "tile-tracks.json"),
    speakerTileAssignmentsPath: join(analysisPath, "speaker-tile-assignments.json"),
    cropPlansPath: join(analysisPath, "crop-plans.json"),
  }
}

export async function fileExists(path: string): Promise<boolean> {
  return Bun.file(path).exists()
}

export function shouldRunExtractAudio(from: ProcessFromStage, hasAudio: boolean, isVideo: boolean): boolean {
  if (!isVideo) return false
  if (from === "scratch") return true
  return !hasAudio
}

export function shouldRunTranscribe(from: ProcessFromStage, hasTranscript: boolean): boolean {
  if (from === "scratch") return true
  return !hasTranscript
}

export function shouldRunSocial(from: ProcessFromStage, isVideo: boolean, socialEnabled = true): boolean {
  if (!socialEnabled || !isVideo) return false
  return from === "scratch" || from === "social"
}

export function socialSkipReason(isVideo: boolean, socialEnabled: boolean): string | undefined {
  if (!socialEnabled) return "social_disabled"
  if (!isVideo) return "audio_only"
  return undefined
}

export function shouldRunTimeline(from: ProcessFromStage): boolean {
  return from === "scratch" || from === "social"
}

export function shouldRunVisualFrames(
  from: ProcessFromStage,
  hasFramesManifest: boolean,
  isVideo: boolean,
  mode: PresentationAnalysisMode = "frames_only",
): boolean {
  if (mode === "off" || !isVideo) return false
  if (from === "scratch" || from === "social") return true
  if (from === "notes") return !hasFramesManifest
  return false
}

export function shouldRunPresentationPipeline(mode: PresentationAnalysisMode): boolean {
  return mode === "deck" || mode === "deck_with_memory"
}

export function shouldRunPresentationVision(mode: PresentationAnalysisMode): boolean {
  return mode === "deck" || mode === "deck_with_memory"
}

export function shouldRunNotes(from: ProcessFromStage, hasNotes: boolean): boolean {
  if (from === "scratch") return true
  if (from === "notes") return !hasNotes
  return from === "social"
}
