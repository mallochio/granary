import type { MeetingTimeline } from "../domain/timeline"
import type { SpeakerTranscript, TranscriptSegment } from "../domain/transcript"
import type { VisualFrameCandidate, VisualFrameTrigger } from "../domain/visual-frame"
import { DEFAULT_VISUAL_FRAMES_CONFIG, type VisualFramesConfig } from "./visual-frames-config"

import { transcriptHasVisualCue } from "./visual-cue-patterns"

const EMPHASIS_SIGNALS = new Set(["engagement", "emphasis", "excitement", "confidence"])

const TRIGGER_PRIORITY: Record<VisualFrameTrigger, number> = {
  visual_phrase: 100,
  curator: 85,
  social_emphasis: 70,
  long_monologue: 50,
  sparse_sample: 10,
}

export function planVisualFrameCandidates(input: {
  transcript: SpeakerTranscript
  timeline?: MeetingTimeline
  durationMs?: number
  config?: VisualFramesConfig
}): VisualFrameCandidate[] {
  const config = input.config ?? DEFAULT_VISUAL_FRAMES_CONFIG
  const candidates: VisualFrameCandidate[] = []

  for (const segment of input.transcript.segments) {
    const duration = segmentDuration(segment)
    if (matchesVisualPhrase(segment.text)) {
      candidates.push({
        startMs: midpointMs(segment),
        trigger: "visual_phrase",
        priority: TRIGGER_PRIORITY.visual_phrase,
        linkedTranscriptId: segment.id,
        captionHint: truncate(segment.text, 140),
      })
    }

    if (duration >= config.longMonologueMs) {
      candidates.push({
        startMs: segment.startMs + Math.floor(duration / 2),
        trigger: "long_monologue",
        priority: TRIGGER_PRIORITY.long_monologue,
        linkedTranscriptId: segment.id,
        captionHint: truncate(segment.text, 140),
      })
    }
  }

  if (input.timeline) {
    for (const event of input.timeline.events) {
      if (event.type !== "social_signal") continue
      if (!EMPHASIS_SIGNALS.has(event.signal.toLowerCase())) continue
      if (event.probability === "low") continue

      candidates.push({
        startMs: midpointMs(event),
        trigger: "social_emphasis",
        priority: TRIGGER_PRIORITY.social_emphasis,
        linkedTranscriptId: event.speakerId,
        captionHint: `${event.signal} (${event.probability ?? "unknown"})`,
      })
    }
  }

  const durationMs = input.durationMs ?? estimateDuration(input.transcript)
  if (durationMs > config.sparseSampleIntervalMs) {
    for (let ms = config.sparseSampleIntervalMs; ms < durationMs; ms += config.sparseSampleIntervalMs) {
      candidates.push({
        startMs: ms,
        trigger: "sparse_sample",
        priority: TRIGGER_PRIORITY.sparse_sample,
      })
    }
  }

  return dedupeVisualFrameCandidates(candidates, config)
}

export function dedupeVisualFrameCandidates(
  candidates: VisualFrameCandidate[],
  config: VisualFramesConfig,
): VisualFrameCandidate[] {
  const sorted = [...candidates].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority
    return a.startMs - b.startMs
  })

  const selected: VisualFrameCandidate[] = []
  for (const candidate of sorted) {
    if (selected.length >= config.maxFrames) break
    const tooClose = selected.some((existing) => Math.abs(existing.startMs - candidate.startMs) < config.minGapMs)
    if (tooClose) continue
    selected.push(candidate)
  }

  return selected.sort((a, b) => a.startMs - b.startMs)
}

function matchesVisualPhrase(text: string): boolean {
  return transcriptHasVisualCue(text)
}

function segmentDuration(segment: TranscriptSegment): number {
  return Math.max(0, (segment.endMs ?? segment.startMs) - segment.startMs)
}

function midpointMs(input: { startMs: number; endMs?: number }): number {
  const end = input.endMs ?? input.startMs
  return input.startMs + Math.floor((end - input.startMs) / 2)
}

function estimateDuration(transcript: SpeakerTranscript): number {
  let max = 0
  for (const segment of transcript.segments) {
    max = Math.max(max, segment.endMs ?? segment.startMs)
  }
  return max
}

function truncate(text: string, maxLength: number): string {
  const trimmed = text.trim().replace(/\s+/g, " ")
  if (trimmed.length <= maxLength) return trimmed
  return `${trimmed.slice(0, maxLength - 1)}…`
}
