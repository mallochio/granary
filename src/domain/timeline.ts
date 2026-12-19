export type TimelineEventBase = {
  id: string
  startMs: number
  endMs?: number
  speakerId?: string
}

export type TranscriptTimelineEvent = TimelineEventBase & {
  type: "transcript"
  text: string
}

export type NoteTimelineEvent = TimelineEventBase & {
  type: "note"
  section: "summary" | "decision" | "action_item" | "risk" | "open_question"
  text: string
  citationIds: string[]
}

export type MeetingTimelineEvent =
  | TranscriptTimelineEvent
  | NoteTimelineEvent

export type MeetingTimeline = {
  meetingId: string
  events: MeetingTimelineEvent[]
}
