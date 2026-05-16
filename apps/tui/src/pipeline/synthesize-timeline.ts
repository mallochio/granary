export type TranscriptSegment = {
  id: string
  speakerId: string
  startMs: number
  endMs: number
  text: string
}

export type SocialSignal = {
  id: string
  signal: string
  meetingStartMs: number
  meetingEndMs: number
  attribution: {
    type: string
    speakerId?: string
    confidence: number
  }
}

export type Timeline = {
  transcriptRows: Array<TranscriptSegment & { signalIds: string[] }>
}

export function synthesizeTimeline(input: {
  transcript: TranscriptSegment[]
  socialSignals: SocialSignal[]
}): Timeline {
  return {
    transcriptRows: input.transcript.map((segment) => ({
      ...segment,
      signalIds: input.socialSignals
        .filter((signal) => signal.attribution.speakerId === segment.speakerId)
        .filter((signal) => signal.meetingStartMs < segment.endMs && signal.meetingEndMs > segment.startMs)
        .map((signal) => signal.id),
    })),
  }
}
