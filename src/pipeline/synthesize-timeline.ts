import type { MeetingTimeline, MeetingTimelineEvent } from "../domain/timeline"
import type { SpeakerTranscript } from "../domain/transcript"

export function synthesizeTimeline(input: {
  meetingId: string
  transcript: SpeakerTranscript
}): MeetingTimeline {
  const events: MeetingTimelineEvent[] = input.transcript.segments.map((segment) => ({
    id: segment.id,
    type: "transcript",
    startMs: segment.startMs,
    endMs: segment.endMs,
    speakerId: segment.speakerId,
    text: segment.text,
  }))

  events.sort((a, b) => a.startMs - b.startMs)

  return {
    meetingId: input.meetingId,
    events,
  }
}
