import type { NoteTimelineEvent, SocialSignalTimelineEvent, TranscriptTimelineEvent } from "../domain/timeline"
import type { MeetingArtifacts, MeetingIndex } from "../storage/file-meeting-store"
import type { TuiModel } from "./open-tui-app"

export function createProcessedMeetingTuiModel(input: {
  meeting: MeetingIndex
  artifacts: MeetingArtifacts
}): TuiModel {
  const transcriptEvents = input.artifacts.timeline.events.filter((event): event is TranscriptTimelineEvent => event.type === "transcript")
  const socialEvents = input.artifacts.timeline.events.filter((event): event is SocialSignalTimelineEvent => event.type === "social_signal")
  const noteEvents = input.artifacts.timeline.events.filter((event): event is NoteTimelineEvent => event.type === "note")

  const transcriptLines = transcriptEvents.map((row) => {
    const relevantSignals = socialEvents
      .filter(s => s.startMs <= (row.endMs ?? 0) && (s.endMs ?? 0) >= row.startMs)
      .map((s) => `[${s.signal}]`)
      .join(" ")
    const relevantSuffix = relevantSignals ? ` ${relevantSignals}` : ""
    return `${formatTime(row.startMs)} ${row.speakerId} ${row.text}${relevantSuffix}`
  })

  const panes = []

  panes.push({
    title: "Overview",
    lines: [
      `ID: ${input.meeting.id}`,
      `Status: ${input.meeting.status}`,
      `Created: ${new Date(input.meeting.createdAt).toLocaleString()}`,
      `Source: ${input.meeting.sourceMediaPath}`
    ]
  })

  if (input.artifacts.notes) {
    panes.push({ title: "Notes", lines: input.artifacts.notes.split("\n") })
  }

  const actionItems = noteEvents.filter(event => event.section === "action_item").map(event => event.text)
  if (actionItems.length > 0) {
    panes.push({ title: "Action Items", lines: actionItems })
  }

  const decisions = noteEvents.filter(event => event.section === "decision").map(event => event.text)
  if (decisions.length > 0) {
    panes.push({ title: "Decisions", lines: decisions })
  }

  if (transcriptLines.length > 0) {
    panes.push({ title: "Transcript", lines: transcriptLines })
  }

  return {
    title: input.meeting.title,
    panes,
  }
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}
