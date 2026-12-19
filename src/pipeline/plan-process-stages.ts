import type { ProcessFromStage } from "../cli/parse-process-args"
import {
  shouldRunExtractAudio,
  shouldRunNotes,
  shouldRunTimeline,
  shouldRunTranscribe,
} from "./process-stage-artifacts"

export type ProcessStageArtifacts = {
  isVideo: boolean
  hasAudio: boolean
  hasTranscript: boolean
  hasNotes: boolean
  hasTimeline: boolean
  hasMemoryStore?: boolean
}

export type ProcessStagePlan = {
  extractAudio: { wouldRun: boolean }
  transcribe: { wouldRun: boolean }
  timeline: { wouldRun: boolean }
  notes: { wouldRun: boolean }
  memoryIndex: { wouldRun: boolean }
}

export function planProcessStages(
  _meetingPath: string,
  from: ProcessFromStage,
  hasArtifacts: ProcessStageArtifacts,
): ProcessStagePlan {
  return {
    extractAudio: { wouldRun: shouldRunExtractAudio(from, hasArtifacts.hasAudio, hasArtifacts.isVideo) },
    transcribe: { wouldRun: shouldRunTranscribe(from, hasArtifacts.hasTranscript) },
    timeline: { wouldRun: shouldRunTimeline(from) || !hasArtifacts.hasTimeline },
    notes: { wouldRun: shouldRunNotes(from, hasArtifacts.hasNotes) },
    memoryIndex: { wouldRun: Boolean(hasArtifacts.hasMemoryStore) },
  }
}

export function formatProcessDryRunReport(meetingId: string, plan: ProcessStagePlan): string {
  return [
    `Dry run: ${meetingId}`,
    `  extract_audio: ${plan.extractAudio.wouldRun ? "run" : "skip"}`,
    `  transcribe: ${plan.transcribe.wouldRun ? "run" : "skip"}`,
    `  timeline: ${plan.timeline.wouldRun ? "run" : "skip"}`,
    `  notes: ${plan.notes.wouldRun ? "run" : "skip"}`,
    `  memory_index: ${plan.memoryIndex.wouldRun ? "run" : "skip"}`,
  ].join("\n")
}
