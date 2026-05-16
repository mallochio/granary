import type { RawSocialSignal, NormalizedSocialSignal } from "../domain/social-signal"

export function remapClipSignalsToMeeting(input: {
  clipId: string
  speakerId: string
  sourceStartMs: number
  signals: RawSocialSignal[]
}): NormalizedSocialSignal[] {
  return input.signals.map((signal) => {
    const meetingStartMs = input.sourceStartMs + signal.startMs
    const meetingEndMs = input.sourceStartMs + signal.endMs
    return {
      ...signal,
      id: `${input.clipId}_${formatMs(meetingStartMs)}_${formatMs(meetingEndMs)}_${signal.signal}`,
      clipId: input.clipId,
      startMs: meetingStartMs,
      endMs: meetingEndMs,
      speakerId: input.speakerId,
    }
  })
}

function formatMs(ms: number): string {
  return ms.toString().padStart(9, "0")
}
