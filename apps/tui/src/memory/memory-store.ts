export type MemoryDocumentKind =
  | "transcript_segment"
  | "note_section"
  | "decision"
  | "action_item"
  | "open_question"
  | "social_signal"
  | "meeting_summary"

export type MemoryDocument = {
  id: string
  meetingId: string
  kind: MemoryDocumentKind
  speakerId?: string
  startMs?: number
  endMs?: number
  content: string
  metadata: Record<string, unknown>
}

export type MemorySearchResult = MemoryDocument & {
  score: number
  source: "keyword" | "vector" | "hybrid"
}

export type MemorySearchInput = {
  query: string
  meetingId?: string
  limit?: number
  includeKinds?: MemoryDocumentKind[]
}

export type MeetingMemoryRecord = {
  id: string
  title: string
  status: string
  durationMs?: number
}

export type MeetingMemoryStore = {
  upsertMeeting(input: MeetingMemoryRecord): Promise<void>
  upsertDocuments(documents: MemoryDocument[]): Promise<void>
  search(input: MemorySearchInput): Promise<MemorySearchResult[]>
}
