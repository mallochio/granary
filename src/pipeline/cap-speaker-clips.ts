import type { SpeakerVideoClipPlan } from "./segment-speaker-video"

export function capSpeakerClips(clips: SpeakerVideoClipPlan[], maxClips: number): SpeakerVideoClipPlan[] {
  if (clips.length <= maxClips) return clips
  return [...clips]
    .sort((left, right) => right.durationMs - left.durationMs)
    .slice(0, maxClips)
}
