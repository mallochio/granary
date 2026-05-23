import type { NormalizedSocialSignal } from "../domain/social-signal"
import type { MeetingTimeline, MeetingTimelineEvent } from "../domain/timeline"
import type { SpeakerTranscript } from "../domain/transcript"
import { attachSignalsToTranscriptRows } from "./attach-transcript-signals"

export function synthesizeTimeline(input: {
  meetingId: string
  transcript: SpeakerTranscript
  socialSignals: NormalizedSocialSignal[]
}): MeetingTimeline {
  const signalRows = input.socialSignals.map((signal) => ({
    id: signal.id,
    speakerId: signal.speakerId,
    startMs: signal.startMs,
    endMs: signal.endMs,
    signal: signal.signal,
  }))

  const attached = attachSignalsToTranscriptRows(
    input.transcript.segments.map((segment) => ({
      id: segment.id,
      speakerId: segment.speakerId,
      startMs: segment.startMs,
      endMs: segment.endMs,
      text: segment.text,
    })),
    signalRows,
  )

  const events: MeetingTimelineEvent[] = []

  for (const row of attached) {
    events.push({
      id: row.id,
      type: "transcript",
      startMs: row.startMs,
      endMs: row.endMs,
      speakerId: row.speakerId,
      text: row.text,
      linkedSignalIds: row.signalIds,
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
