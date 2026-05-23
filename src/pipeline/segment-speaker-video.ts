import { capSpeakerClips } from "./cap-speaker-clips"
import { type ClipPlanningConfig, DEFAULT_CLIP_PLANNING_CONFIG } from "./clip-planning-config"

export type SpeakerTurn = {
  speakerId: string
  startMs: number
  endMs: number
}

export type ClipPlanningOptions = ClipPlanningConfig

export type SpeakerVideoClipPlan = {
  id: string
  speakerId: string
  sourceStartMs: number
  sourceEndMs: number
  durationMs: number
  reason: "speaker_turn" | "merged_speaker_turns"
  containsSingleExpectedSpeaker: boolean
  qualityWarnings: string[]
}

export function planSpeakerVideoClips(
  turns: SpeakerTurn[],
  options: Partial<ClipPlanningOptions> = {},
): SpeakerVideoClipPlan[] {
  const resolved: ClipPlanningOptions = { ...DEFAULT_CLIP_PLANNING_CONFIG, ...options }
  const groups: SpeakerTurn[][] = []

  for (const turn of turns) {
    const current = groups[groups.length - 1]
    const previous = current?.[current.length - 1]
    if (current && previous && previous.speakerId === turn.speakerId && turn.startMs - previous.endMs <= resolved.mergeGapMs) {
      current.push(turn)
    } else {
      groups.push([turn])
    }
  }

  const clips: SpeakerVideoClipPlan[] = []
  for (const group of groups) {
    const first = group[0]
    const last = group[group.length - 1]
    const padded = clampPaddedWindow(first.speakerId, first.startMs, last.endMs, turns, resolved.paddingMs)
    const chunks = splitByMaxDuration(padded.startMs, padded.endMs, resolved.maxClipDurationMs)

    for (const [chunkIndex, chunk] of chunks.entries()) {
      const durationMs = chunk.endMs - chunk.startMs
      if (durationMs < resolved.minDurationMs) continue

      const qualityWarnings = [...padded.qualityWarnings]
      if (chunks.length > 1) qualityWarnings.push("split_max_duration")

      clips.push({
        id: `${first.speakerId}_${formatMs(chunk.startMs)}_${formatMs(chunk.endMs)}${chunks.length > 1 ? `_p${chunkIndex}` : ""}`,
        speakerId: first.speakerId,
        sourceStartMs: chunk.startMs,
        sourceEndMs: chunk.endMs,
        durationMs,
        reason: group.length > 1 ? "merged_speaker_turns" : "speaker_turn",
        containsSingleExpectedSpeaker: qualityWarnings.length === 0,
        qualityWarnings,
      })
    }
  }

  return capSpeakerClips(clips, resolved.maxClipsPerMeeting)
}

function clampPaddedWindow(
  speakerId: string,
  turnStartMs: number,
  turnEndMs: number,
  allTurns: SpeakerTurn[],
  paddingMs: number,
): { startMs: number; endMs: number; qualityWarnings: string[] } {
  let startMs = Math.max(0, turnStartMs - paddingMs)
  let endMs = turnEndMs + paddingMs
  const qualityWarnings: string[] = []

  for (const other of allTurns) {
    if (other.speakerId === speakerId) continue
    if (other.endMs <= startMs || other.startMs >= endMs) continue

    if (other.startMs > turnStartMs && other.startMs < endMs) {
      endMs = Math.min(endMs, other.startMs)
      qualityWarnings.push("overlapping_speaker")
    }
    if (other.endMs < turnEndMs && other.endMs > startMs) {
      startMs = Math.max(startMs, other.endMs)
      qualityWarnings.push("overlapping_speaker")
    }
  }

  return { startMs, endMs, qualityWarnings: [...new Set(qualityWarnings)] }
}

function splitByMaxDuration(startMs: number, endMs: number, maxDurationMs: number): Array<{ startMs: number; endMs: number }> {
  if (endMs - startMs <= maxDurationMs) return [{ startMs, endMs }]
  const chunks: Array<{ startMs: number; endMs: number }> = []
  let cursor = startMs
  while (cursor < endMs) {
    const chunkEnd = Math.min(endMs, cursor + maxDurationMs)
    chunks.push({ startMs: cursor, endMs: chunkEnd })
    cursor = chunkEnd
  }
  return chunks
}

function formatMs(ms: number): string {
  return ms.toString().padStart(9, "0")
}
