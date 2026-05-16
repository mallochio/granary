import type { TuiModel } from "./open-tui-app"
import type { MeetingIndex, MeetingArtifacts } from "../storage/file-meeting-store"

export function createProcessedMeetingTuiModel(input: {
  meeting: MeetingIndex
  artifacts: MeetingArtifacts
}): TuiModel {
  const signalById = new Map(input.artifacts.social.signals.map((signal) => [signal.id, signal]))

  const transcriptLines = input.artifacts.timeline.transcriptRows.map((row) => {
    const badges = row.signalIds
      .map((id) => signalById.get(id)?.signal)
      .filter(Boolean)
      .map((signal) => `[${signal}]`)
      .join(" ")
    return `${formatTime(row.startMs)} ${row.speakerId} ${row.text}${badges ? ` ${badges}` : ""}`
  })

  const panes = []

  if (transcriptLines.length > 0) {
    panes.push({ title: "Transcript", lines: transcriptLines })
  }

  if (input.artifacts.notes) {
    panes.push({ title: "Notes", lines: input.artifacts.notes.split("\n") })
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
