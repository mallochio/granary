import type { SpeakerVideoClipPlan } from "./segment-speaker-video"

export type SegmentForScoring = {
  speakerId: string
  startMs: number
  endMs: number
  text?: string
}

export function countClipSegmentContent(
  clip: Pick<SpeakerVideoClipPlan, "speakerId" | "sourceStartMs" | "sourceEndMs">,
  segments: SegmentForScoring[],
): { wordCount: number; segmentCount: number } {
  let wordCount = 0
  let segmentCount = 0

  for (const segment of segments) {
    if (segment.speakerId !== clip.speakerId) continue
    if (segment.startMs >= clip.sourceEndMs || segment.endMs <= clip.sourceStartMs) continue

    segmentCount += 1
    wordCount += segment.text?.length ?? 0
  }

  return { wordCount, segmentCount }
}

export function scoreClipInformativeness(
  clip: SpeakerVideoClipPlan,
  segments?: SegmentForScoring[],
): { wordCount: number; segmentCount: number } {
  if (segments) {
    return countClipSegmentContent(clip, segments)
  }

  return {
    wordCount: clip.wordCount ?? 0,
    segmentCount: clip.segmentCount ?? 0,
  }
}

function compareClipInformativeness(
  left: SpeakerVideoClipPlan,
  right: SpeakerVideoClipPlan,
  segments?: SegmentForScoring[],
): number {
  const leftScore = scoreClipInformativeness(left, segments)
  const rightScore = scoreClipInformativeness(right, segments)

  if (rightScore.wordCount !== leftScore.wordCount) {
    return rightScore.wordCount - leftScore.wordCount
  }

  if (rightScore.segmentCount !== leftScore.segmentCount) {
    return rightScore.segmentCount - leftScore.segmentCount
  }

  return right.durationMs - left.durationMs
}

export function capSpeakerClips(
  clips: SpeakerVideoClipPlan[],
  maxClips: number,
  segments?: SegmentForScoring[],
): SpeakerVideoClipPlan[] {
  if (clips.length <= maxClips) return clips

  return [...clips]
    .sort((left, right) => compareClipInformativeness(left, right, segments))
    .slice(0, maxClips)
}
