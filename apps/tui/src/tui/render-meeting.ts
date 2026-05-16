import type { MeetingTimelineEvent, SocialSignalTimelineEvent, TranscriptTimelineEvent } from "../domain/timeline"

export type RenderMeetingInput = {
  title: string
  events: MeetingTimelineEvent[]
  notes?: string
}

export function renderMeetingText(input: RenderMeetingInput): string {
  const transcriptEvents = input.events.filter((event): event is TranscriptTimelineEvent => event.type === "transcript")
  const socialEvents = input.events.filter((event): event is SocialSignalTimelineEvent => event.type === "social_signal")
  
  const rows = transcriptEvents.map((row) => {
    const relevantSignals = socialEvents
      .filter(s => s.startMs <= (row.endMs ?? 0) && (s.endMs ?? 0) >= row.startMs)
      .map((s) => `[${s.signal}]`)
      .join(" ")
    return `${formatTime(row.startMs)} ${row.speakerId} ${row.text}${relevantSignals ? ` ${relevantSignals}` : ""}`
  })

  return [input.title, ...rows, input.notes].filter(Boolean).join("\n")
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}
