import type { ResolvedPresentationConfig } from "../config/presentation-config"
import type { PresentationSegment } from "../domain/presentation"
import type { SpeakerTranscript } from "../domain/transcript"
import type { VisualFramesManifest } from "../domain/visual-frame"

const VISUAL_PHRASE_PATTERNS = [
  /\bas you can see\b/i,
  /\bthis slide\b/i,
  /\bon the screen\b/i,
  /\blet me share\b/i,
  /\bpresentation\b/i,
  /\bwalk you through\b/i,
  /\bthe chart\b/i,
  /\bspreadsheet\b/i,
]

type Window = {
  startMs: number
  endMs: number
  cues: number
}

export function detectPresentationSegments(input: {
  transcript: SpeakerTranscript
  frames?: VisualFramesManifest
  durationMs?: number
  config: ResolvedPresentationConfig
}): PresentationSegment[] {
  if (!input.config.detection.enabled) return []

  const windows: Window[] = []
  for (const segment of input.transcript.segments) {
    const endMs = segment.endMs ?? segment.startMs
    const duration = endMs - segment.startMs
    const visualCue = VISUAL_PHRASE_PATTERNS.some((pattern) => pattern.test(segment.text))
    const longMonologue = duration >= input.config.detection.minDurationMs / 2

    if (!visualCue && !longMonologue) continue

    windows.push({
      startMs: segment.startMs,
      endMs,
      cues: visualCue ? 2 : 1,
    })
  }

  const merged = mergeWindows(windows, input.config.detection.mergeGapMs)
  const durationMs = input.durationMs ?? estimateDuration(input.transcript)

  const segments: PresentationSegment[] = []
  for (const [index, window] of merged.entries()) {
    const span = window.endMs - window.startMs
    if (span < input.config.detection.minDurationMs) continue

    const frameIds = (input.frames?.frames ?? [])
      .filter((frame) => frame.startMs >= window.startMs && frame.startMs <= window.endMs)
      .map((frame) => frame.id)

    const confidence = Math.min(1, window.cues / 4 + (frameIds.length > 2 ? 0.25 : 0))
    segments.push({
      id: `pres_${index + 1}`,
      startMs: window.startMs,
      endMs: window.endMs,
      detection: window.cues >= 2 ? "transcript_cues" : "monologue",
      confidence,
      frameIds,
    })
  }

  if (segments.length === 0 && durationMs > input.config.detection.minDurationMs) {
    const frameIds = (input.frames?.frames ?? []).map((frame) => frame.id)
    if (frameIds.length >= 3) {
      segments.push({
        id: "pres_1",
        startMs: input.frames?.frames[0]?.startMs ?? 0,
        endMs: input.frames?.frames.at(-1)?.startMs ?? durationMs,
        detection: "screen_share_heuristic",
        confidence: 0.5,
        frameIds,
      })
    }
  }

  return segments
}

function mergeWindows(windows: Window[], mergeGapMs: number): Window[] {
  if (windows.length === 0) return []
  const sorted = [...windows].sort((a, b) => a.startMs - b.startMs)
  const merged: Window[] = [{ ...sorted[0] }]

  for (let index = 1; index < sorted.length; index++) {
    const current = sorted[index]
    const last = merged[merged.length - 1]
    if (current.startMs - last.endMs <= mergeGapMs) {
      last.endMs = Math.max(last.endMs, current.endMs)
      last.cues += current.cues
      continue
    }
    merged.push({ ...current })
  }

  return merged
}

function estimateDuration(transcript: SpeakerTranscript): number {
  let max = 0
  for (const segment of transcript.segments) {
    max = Math.max(max, segment.endMs ?? segment.startMs)
  }
  return max
}
