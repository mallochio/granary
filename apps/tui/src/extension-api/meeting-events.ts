import type { MeetingIndex } from "../storage/file-meeting-store"

export type MeetingEventName =
  | "meeting.imported"
  | "meeting.processing.stage"
  | "meeting.processed"
  | "meeting.failed"

export type MeetingImportedEvent = {
  name: "meeting.imported"
  meeting: MeetingIndex
  meetingPath: string
}

export type MeetingProcessingStageEvent = {
  name: "meeting.processing.stage"
  meetingId: string
  meetingPath: string
  stage: string
  status: "started" | "completed" | "failed"
  details?: Record<string, unknown>
}

export type MeetingProcessedEvent = {
  name: "meeting.processed"
  meeting: MeetingIndex
  meetingPath: string
  notesPath?: string
  timelinePath?: string
}

export type MeetingFailedEvent = {
  name: "meeting.failed"
  meetingId: string
  meetingPath: string
  stage: string
  message: string
}

export type MeetingEvent =
  | MeetingImportedEvent
  | MeetingProcessingStageEvent
  | MeetingProcessedEvent
  | MeetingFailedEvent

export type MeetingExporter = {
  export(input: {
    meeting: MeetingIndex
    meetingPath: string
    notesPath?: string
    timelinePath?: string
  }): Promise<void>
}

export type MeetingEventHandler = (event: MeetingEvent) => void | Promise<void>
