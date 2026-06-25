import type { ProcessFromStage } from "../cli/parse-process-args"
import { resolvePresentationConfig } from "../config/presentation-config"
import type { GranaryPresentationConfig, PresentationAnalysisMode } from "../config/presentation-config"
import type { SpeakerTranscript } from "../domain/transcript"
import { type ClipPlanningConfig, DEFAULT_CLIP_PLANNING_CONFIG } from "./clip-planning-config"
import {
  shouldRunExtractAudio,
  shouldRunFrameCuration,
  shouldRunNotes,
  shouldRunPresentationAnalysis,
  shouldRunPresentationDeck,
  shouldRunPresentationDetect,
  shouldRunPresentationVision,
  shouldRunPreviewFrames,
  shouldRunSocial,
  shouldRunTimeline,
  shouldRunTranscribe,
  shouldRunVisualFrames,
} from "./process-stage-artifacts"
import { planSpeakerVideoClips } from "./segment-speaker-video"

export type ProcessStageArtifacts = {
  isVideo: boolean
  hasAudio: boolean
  hasTranscript: boolean
  hasNotes: boolean
  hasTimeline: boolean
  hasFramesManifest: boolean
  hasPreviewFramesManifest?: boolean
  hasFrameCuration?: boolean
  presentationConfig?: GranaryPresentationConfig
  hasPresentationSegments: boolean
  hasPresentationDeck: boolean
  hasPresentationAnalysis: boolean
  presentationMode: PresentationAnalysisMode
  transcript?: SpeakerTranscript
  durationMs?: number
  hasMemoryStore?: boolean
  socialEnabled?: boolean
  hasVisionProvider?: boolean
}

export type ProcessStagePlan = {
  extractAudio: { wouldRun: boolean }
  transcribe: { wouldRun: boolean }
  social: { wouldRun: boolean; clipCount: number; clipCountSource: "transcript" | "estimate" }
  timeline: { wouldRun: boolean }
  visualFrames: { wouldRun: boolean }
  previewFrames: { wouldRun: boolean }
  frameCuration: { wouldRun: boolean }
  presentation: { wouldRun: boolean }
  presentationVision: { wouldRun: boolean }
  notes: { wouldRun: boolean }
  memoryIndex: { wouldRun: boolean }
}

export function estimateClipCount(
  durationMs: number | undefined,
  clipPlanning: ClipPlanningConfig = DEFAULT_CLIP_PLANNING_CONFIG,
): number {
  if (!durationMs || durationMs <= 0) return 0
  const raw = Math.ceil(durationMs / clipPlanning.minDurationMs)
  return Math.min(clipPlanning.maxClipsPerMeeting, Math.max(1, raw))
}

export function planProcessStages(
  _meetingPath: string,
  from: ProcessFromStage,
  hasArtifacts: ProcessStageArtifacts,
  options: { clipPlanning?: ClipPlanningConfig } = {},
): ProcessStagePlan {
  const clipPlanning = options.clipPlanning ?? DEFAULT_CLIP_PLANNING_CONFIG
  const socialEnabled = hasArtifacts.socialEnabled ?? true
  const wouldRunSocial = shouldRunSocial(from, hasArtifacts.isVideo, socialEnabled)
  const mode = hasArtifacts.presentationMode
  const presentationConfig = resolvePresentationConfig(hasArtifacts.presentationConfig)
  const curatorEnabled = presentationConfig.curator.enabled

  let clipCount = 0
  let clipCountSource: ProcessStagePlan["social"]["clipCountSource"] = "estimate"
  if (wouldRunSocial) {
    if (hasArtifacts.transcript) {
      clipCount = planSpeakerVideoClips(hasArtifacts.transcript.segments, clipPlanning).length
      clipCountSource = "transcript"
    } else {
      clipCount = estimateClipCount(hasArtifacts.durationMs, clipPlanning)
    }
  }

  const wouldRunPresentation =
    shouldRunPresentationAnalysis(mode)
    && hasArtifacts.isVideo
    && (
      shouldRunPresentationDetect(from, hasArtifacts.hasPresentationSegments, mode)
      || shouldRunPresentationDeck(from, hasArtifacts.hasPresentationDeck, mode)
    )

  return {
    extractAudio: { wouldRun: shouldRunExtractAudio(from, hasArtifacts.hasAudio, hasArtifacts.isVideo) },
    transcribe: { wouldRun: shouldRunTranscribe(from, hasArtifacts.hasTranscript) },
    social: { wouldRun: wouldRunSocial, clipCount, clipCountSource },
    timeline: { wouldRun: shouldRunTimeline(from) || !hasArtifacts.hasTimeline },
    visualFrames: {
      wouldRun: shouldRunVisualFrames(from, hasArtifacts.hasFramesManifest, hasArtifacts.isVideo, mode),
    },
    previewFrames: {
      wouldRun: shouldRunPreviewFrames(
        from,
        Boolean(hasArtifacts.hasPreviewFramesManifest),
        curatorEnabled,
        hasArtifacts.isVideo,
        mode,
      ),
    },
    frameCuration: {
      wouldRun: shouldRunFrameCuration(
        from,
        Boolean(hasArtifacts.hasFrameCuration),
        curatorEnabled,
        hasArtifacts.isVideo,
        Boolean(hasArtifacts.hasVisionProvider),
        mode,
      ),
    },
    presentation: { wouldRun: wouldRunPresentation },
    presentationVision: {
      wouldRun: shouldRunPresentationVision(
        from,
        hasArtifacts.hasPresentationAnalysis,
        mode,
        Boolean(hasArtifacts.hasVisionProvider),
      ),
    },
    notes: { wouldRun: shouldRunNotes(from, hasArtifacts.hasNotes) },
    memoryIndex: { wouldRun: Boolean(hasArtifacts.hasMemoryStore) },
  }
}

export function formatProcessDryRunReport(meetingId: string, plan: ProcessStagePlan): string {
  const socialDetail = plan.social.wouldRun
    ? `${plan.social.clipCount} clips (${plan.social.clipCountSource})`
    : "skipped"

  return [
    `Dry run: ${meetingId}`,
    `  extract_audio: ${plan.extractAudio.wouldRun ? "run" : "skip"}`,
    `  transcribe: ${plan.transcribe.wouldRun ? "run" : "skip"}`,
    `  social: ${plan.social.wouldRun ? socialDetail : "skip"}`,
    `  timeline: ${plan.timeline.wouldRun ? "run" : "skip"}`,
    `  visual_frames: ${plan.visualFrames.wouldRun ? "run" : "skip"}`,
    `  preview_frames: ${plan.previewFrames.wouldRun ? "run" : "skip"}`,
    `  frame_curation: ${plan.frameCuration.wouldRun ? "run" : "skip"}`,
    `  presentation: ${plan.presentation.wouldRun ? "run" : "skip"}`,
    `  presentation_vision: ${plan.presentationVision.wouldRun ? "run" : "skip"}`,
    `  notes: ${plan.notes.wouldRun ? "run" : "skip"}`,
    `  memory_index: ${plan.memoryIndex.wouldRun ? "run" : "skip"}`,
  ].join("\n")
}
