import type { NormalizedSocialSignal } from "../domain/social-signal"
import type { SpeakerTranscript } from "../domain/transcript"
import type { MemoryDocument } from "./memory-store"

export function extractMemoryDocuments(input: {
  meetingId: string
  meetingTitle?: string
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
      metadata: meetingMetadata(input.meetingTitle),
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
      content: buildSignalContent(signal),
      metadata: meetingMetadata(input.meetingTitle, { probability: signal.probability }),
    })
  }

  if (input.notes) {
    documents.push({
      id: `${input.meetingId}-notes`,
      meetingId: input.meetingId,
      kind: "meeting_summary",
      content: input.notes,
      metadata: meetingMetadata(input.meetingTitle),
    })
    documents.push(...extractNoteSectionDocuments(input.meetingId, input.notes, input.meetingTitle))
  }

  return documents
}

function meetingMetadata(meetingTitle?: string, metadata: Record<string, unknown> = {}): Record<string, unknown> {
  return meetingTitle ? { meetingTitle, ...metadata } : metadata
}

export function extractNoteSectionDocuments(meetingId: string, notes: string, meetingTitle?: string): MemoryDocument[] {
  const documents: MemoryDocument[] = []
  const sections = notes.split(/^##\s+/m).filter(Boolean)

  for (const [index, section] of sections.entries()) {
    const [headingLine, ...bodyLines] = section.split("\n")
    const heading = headingLine.trim().toLowerCase()
    const content = bodyLines.join("\n").trim()
    if (!content) continue

    const kind = classifyNoteSectionKind(heading)

    documents.push({
      id: `${meetingId}-note-section-${index}`,
      meetingId,
      kind,
      content: `${headingLine.trim()}: ${content}`,
      metadata: meetingMetadata(meetingTitle, { sectionHeading: headingLine.trim() }),
    })
  }

  return documents
}

function buildSignalContent(signal: NormalizedSocialSignal): string {
  const rationale = signal.rationale ? `: ${signal.rationale}` : ""
  return `[${signal.signal}] during ${signal.speakerId} turn${rationale}`
}

function classifyNoteSectionKind(heading: string): string {
  if (heading.includes("decision")) return "decision"
  if (heading.includes("action")) return "action_item"
  if (heading.includes("question")) return "open_question"
  return "note_section"
}

