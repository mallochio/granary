import type { MemoryDocument } from "./memory-store"
import type { SpeakerTranscript } from "../pipeline/process-meeting"

export function extractMemoryDocuments(input: {
  meetingId: string
  transcript: SpeakerTranscript
  notes?: string
}): MemoryDocument[] {
  const documents: MemoryDocument[] = []

  for (const segment of input.transcript.segments) {
    documents.push({
      id: `${input.meetingId}-${segment.id}`,
      meetingId: input.meetingId,
      kind: "transcript_segment",
      speakerId: segment.speakerId,
      startMs: segment.startMs,
      endMs: segment.endMs,
      content: segment.text,
      metadata: {},
    })
  }

  if (input.notes) {
    documents.push({
      id: `${input.meetingId}-notes`,
      meetingId: input.meetingId,
      kind: "meeting_summary",
      content: input.notes,
      metadata: {},
    })
  }

  return documents
}
