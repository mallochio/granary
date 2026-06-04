import type { SocialSignalModality, SocialSignalProbability } from "./social-signal"

export type TimelineEventBase = {
  id: string
  startMs: number
  endMs?: number
  speakerId?: string
}

export type TranscriptTimelineEvent = TimelineEventBase & {
  type: "transcript"
  text: string
  linkedSignalIds?: string[]
}

export type SocialSignalTimelineEvent = TimelineEventBase & {
  type: "social_signal"
  signal: string
  probability?: SocialSignalProbability
  rationale?: string
  modality?: SocialSignalModality
}

export type NoteTimelineEvent = TimelineEventBase & {
  type: "note"
  section: "summary" | "decision" | "action_item" | "risk" | "open_question" | "presentation"
  text: string
  citationIds: string[]
}

export type VisualFrameTimelineEvent = TimelineEventBase & {
  type: "visual_frame"
  frameId: string
  framePath: string
  caption?: string
  trigger?: string
}

export type ChatCitation = {
  eventId: string
  startMs?: number
  endMs?: number
  quote?: string
}

export type ChatTimelineEvent = {
  id: string
  type: "chat_answer"
  createdAt: string
  query: string
  answer: string
  citations: ChatCitation[]
}

export type MeetingTimelineEvent =
  | TranscriptTimelineEvent
  | SocialSignalTimelineEvent
  | NoteTimelineEvent
  | ChatTimelineEvent

export type MeetingTimeline = {
  meetingId: string
  events: MeetingTimelineEvent[]
}
