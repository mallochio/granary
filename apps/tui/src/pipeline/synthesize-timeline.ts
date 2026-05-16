import type { TranscriptSegment, SpeakerTranscript } from "../domain/transcript"
import type { NormalizedSocialSignal } from "../domain/social-signal"
import type { MeetingTimeline, MeetingTimelineEvent } from "../domain/timeline"

export function synthesizeTimeline(input: {
  meetingId: string
  transcript: SpeakerTranscript
  socialSignals: NormalizedSocialSignal[]
}): MeetingTimeline {
  const events: MeetingTimelineEvent[] = []

  for (const seg of input.transcript.segments) {
    events.push({
      id: seg.id,
      type: "transcript",
      startMs: seg.startMs,
      endMs: seg.endMs,
      speakerId: seg.speakerId,
      text: seg.text,
    })
  }

  for (const sig of input.socialSignals) {
    events.push({
      id: sig.id,
      type: "social_signal",
      startMs: sig.startMs,
      endMs: sig.endMs,
      speakerId: sig.speakerId,
      signal: sig.signal,
      probability: sig.probability,
      rationale: sig.rationale,
      modality: sig.modality,
    })
  }

  // Sort by startMs, then by transcript before signal if same time
  events.sort((a, b) => {
    if (a.startMs !== b.startMs) return a.startMs - b.startMs
    if (a.type !== b.type) return a.type === "transcript" ? -1 : 1
    return 0
  })

  return {
    meetingId: input.meetingId,
    events,
  }
}
