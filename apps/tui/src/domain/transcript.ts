export type TranscriptSpeaker = {
  id: string
  label: string
  source?: string
}

export type TranscriptSegment = {
  id: string
  speakerId: string
  startMs: number
  endMs: number
  text: string
}

export type SpeakerTranscript = {
  speakers: TranscriptSpeaker[]
  segments: TranscriptSegment[]
}
