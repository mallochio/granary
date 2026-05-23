import type { MemoryDocument } from "./memory-store"
import type { SpeakerTranscript } from "../domain/transcript"
import type { NormalizedSocialSignal } from "../domain/social-signal"

export function extractMemoryDocuments(input: {
  meetingId: string
  transcript: SpeakerTranscript
  socialSignals?: NormalizedSocialSignal[]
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

  for (const signal of input.socialSignals ?? []) {
    documents.push({
      id: `${input.meetingId}-${signal.id}`,
      meetingId: input.meetingId,
      kind: "social_signal",
      speakerId: signal.speakerId,
      startMs: signal.startMs,
      endMs: signal.endMs,
      content: `[${signal.signal}] during ${signal.speakerId} turn${signal.rationale ? `: ${signal.rationale}` : ""}`,
      metadata: { probability: signal.probability },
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
    documents.push(...extractNoteSectionDocuments(input.meetingId, input.notes))
  }

  return documents
}

export function extractNoteSectionDocuments(meetingId: string, notes: string): MemoryDocument[] {
  const documents: MemoryDocument[] = []
  const sections = notes.split(/^##\s+/m).filter(Boolean)

  for (const [index, section] of sections.entries()) {
    const [headingLine, ...bodyLines] = section.split("\n")
    const heading = headingLine.trim().toLowerCase()
    const content = bodyLines.join("\n").trim()
    if (!content) continue

    const kind = heading.includes("decision")
      ? "decision"
      : heading.includes("action")
        ? "action_item"
        : heading.includes("question")
          ? "open_question"
          : "note_section"

    documents.push({
      id: `${meetingId}-note-section-${index}`,
      meetingId,
      kind,
      content: `${headingLine.trim()}: ${content}`,
      metadata: { sectionHeading: headingLine.trim() },
    })
  }

  return documents
}
