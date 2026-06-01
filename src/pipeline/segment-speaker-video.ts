import { type SegmentForScoring, capSpeakerClips, countClipSegmentContent } from "./cap-speaker-clips"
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
  wordCount: number
  segmentCount: number
  reason: "speaker_turn" | "merged_speaker_turns"
  containsSingleExpectedSpeaker: boolean
  qualityWarnings: string[]
}

export function planSpeakerVideoClips(
  turns: Array<SpeakerTurn & { text?: string }>,
  options: Partial<ClipPlanningOptions> = {},
): SpeakerVideoClipPlan[] {
  const resolved: ClipPlanningOptions = { ...DEFAULT_CLIP_PLANNING_CONFIG, ...options }
  const segments = turns as SegmentForScoring[]

  const groups = groupSpeakerTurns(turns, resolved.mergeGapMs)
  const clips = groups.flatMap((group) => planClipsForGroup(group, turns, segments, resolved))

  return capSpeakerClips(clips, resolved.maxClipsPerMeeting, segments)
}

function groupSpeakerTurns(turns: SpeakerTurn[], mergeGapMs: number): SpeakerTurn[][] {
  const groups: SpeakerTurn[][] = []

  for (const turn of turns) {
    const current = groups.at(-1)
    const previous = current?.at(-1)
    const canMerge = Boolean(current && previous && previous.speakerId === turn.speakerId && turn.startMs - previous.endMs <= mergeGapMs)

    if (canMerge) {
      current.push(turn)
      continue
    }

    groups.push([turn])
  }

  return groups
}

function planClipsForGroup(
  group: SpeakerTurn[],
  allTurns: SpeakerTurn[],
  segments: SegmentForScoring[],
  resolved: ClipPlanningOptions,
): SpeakerVideoClipPlan[] {
  const first = group[0]
  const last = group.at(-1)
  if (!first || !last) return []

  const padded = clampPaddedWindow(first.speakerId, first.startMs, last.endMs, allTurns, resolved.paddingMs)
  const chunks = splitByMaxDuration(padded.startMs, padded.endMs, resolved.maxClipDurationMs)

  const reason: SpeakerVideoClipPlan["reason"] = group.length > 1 ? "merged_speaker_turns" : "speaker_turn"

  return chunks.flatMap((chunk, chunkIndex) => {
    const durationMs = chunk.endMs - chunk.startMs
    if (durationMs < resolved.minDurationMs) return []

    const qualityWarnings = buildQualityWarnings({
      paddedWarnings: padded.qualityWarnings,
      shouldWarnSplitMaxDuration: chunks.length > 1,
    })

    const suffix = chunks.length > 1 ? `_p${chunkIndex}` : ""
    const id = `${first.speakerId}_${formatMs(chunk.startMs)}_${formatMs(chunk.endMs)}${suffix}`
    const { wordCount, segmentCount } = countClipSegmentContent(
      {
        speakerId: first.speakerId,
        sourceStartMs: chunk.startMs,
        sourceEndMs: chunk.endMs,
      },
      segments,
    )

    return [
      {
        id,
        speakerId: first.speakerId,
        sourceStartMs: chunk.startMs,
        sourceEndMs: chunk.endMs,
        durationMs,
        wordCount,
        segmentCount,
        reason,
        containsSingleExpectedSpeaker: qualityWarnings.length === 0,
        qualityWarnings,
      },
    ]
  })
}

function buildQualityWarnings(input: {
  paddedWarnings: string[]
  shouldWarnSplitMaxDuration: boolean
}): string[] {
  const qualityWarnings = [...input.paddedWarnings]
  if (input.shouldWarnSplitMaxDuration) qualityWarnings.push("split_max_duration")
  return qualityWarnings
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
