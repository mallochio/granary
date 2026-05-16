export type SpeakerTurn = {
  speakerId: string
  startMs: number
  endMs: number
}

export type ClipPlanningOptions = {
  mergeGapMs: number
  paddingMs: number
  minDurationMs: number
}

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
  options: ClipPlanningOptions,
): SpeakerVideoClipPlan[] {
  const groups: SpeakerTurn[][] = []

  for (const turn of turns) {
    const current = groups[groups.length - 1]
    const previous = current?.[current.length - 1]
    if (current && previous && previous.speakerId === turn.speakerId && turn.startMs - previous.endMs <= options.mergeGapMs) {
      current.push(turn)
    } else {
      groups.push([turn])
    }
  }

  return groups.flatMap((group) => {
    const first = group[0]
    const last = group[group.length - 1]
    const startMs = Math.max(0, first.startMs - options.paddingMs)
    const endMs = last.endMs + options.paddingMs
    const durationMs = endMs - startMs

    if (durationMs < options.minDurationMs) return []

    return [
      {
        id: `${first.speakerId}_${formatMs(startMs)}_${formatMs(endMs)}`,
        speakerId: first.speakerId,
        sourceStartMs: startMs,
        sourceEndMs: endMs,
        durationMs,
        reason: group.length > 1 ? "merged_speaker_turns" : "speaker_turn",
        containsSingleExpectedSpeaker: true,
        qualityWarnings: [],
      },
    ]
  })
}

function formatMs(ms: number): string {
  return ms.toString().padStart(9, "0")
}
