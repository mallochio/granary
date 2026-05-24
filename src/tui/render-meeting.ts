import type { MeetingTimelineEvent, SocialSignalTimelineEvent, TranscriptTimelineEvent } from "../domain/timeline"
import { attachSignalsToTranscriptRows } from "../pipeline/attach-transcript-signals"

export type RenderMeetingInput = {
  title: string
  events: MeetingTimelineEvent[]
  notes?: string
}

export function renderMeetingText(input: RenderMeetingInput): string {
  const transcriptEvents = input.events.filter((event): event is TranscriptTimelineEvent => event.type === "transcript")
  const socialEvents = input.events.filter((event): event is SocialSignalTimelineEvent => event.type === "social_signal")

  const attached = attachSignalsToTranscriptRows(
    transcriptEvents.map((row) => ({
      id: row.id,
      speakerId: row.speakerId ?? "unknown",
      startMs: row.startMs,
      endMs: row.endMs ?? row.startMs,
      text: row.text,
    })),
    socialEvents.map((signal) => ({
      id: signal.id,
      speakerId: signal.speakerId,
      startMs: signal.startMs,
      endMs: signal.endMs ?? signal.startMs,
      signal: signal.signal,
    })),
  )

  const rows = attached.map((row) => {
    const badges = row.signalLabels.map((signal) => `[${signal}]`).join(" ")
    const badgesSuffix = badges ? ` ${badges}` : ""
    return `${formatTime(row.startMs)} ${row.speakerId} ${row.text}${badgesSuffix}`
  })

  return [input.title, ...rows, input.notes].filter(Boolean).join("\n")
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}
