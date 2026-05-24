import type { MeetingTimeline, SocialSignalTimelineEvent, TranscriptTimelineEvent } from "../domain/timeline"
import type { MemorySearchResult } from "../memory/memory-store"
import { attachSignalsToTranscriptRows } from "./attach-transcript-signals"

export type BuildMeetingChatPromptInput = {
  meeting: { id: string; title: string }
  timeline: MeetingTimeline
  notes?: string
  query: string
}

export function buildMeetingChatPrompt(input: BuildMeetingChatPromptInput): string {
  const transcriptEvents = input.timeline.events.filter((event): event is TranscriptTimelineEvent => event.type === "transcript")
  const socialEvents = input.timeline.events.filter((event): event is SocialSignalTimelineEvent => event.type === "social_signal")

  const attached = attachSignalsToTranscriptRows(
    transcriptEvents.map((segment) => ({
      id: segment.id,
      speakerId: segment.speakerId ?? "unknown",
      startMs: segment.startMs,
      endMs: segment.endMs ?? segment.startMs,
      text: segment.text,
    })),
    socialEvents.map((signal) => ({
      id: signal.id,
      speakerId: signal.speakerId,
      startMs: signal.startMs,
      endMs: signal.endMs ?? signal.startMs,
      signal: signal.signal,
    })),
  )

  const formattedTranscript = attached
    .map((seg) => {
      const time = formatTime(seg.startMs)
      const badges = seg.signalLabels.map((signal) => `[${signal}]`).join(" ")
      const badgesSuffix = badges ? ` ${badges}` : ""
      return `[${time}] ${seg.speakerId}: ${seg.text}${badgesSuffix}`
    })
    .join("\n")

  return `You are Granary, an AI meeting assistant. Answer the user's query using the following context from the meeting "${input.meeting.title}".
If the context doesn't have the answer, say so. Do not make things up.
You must cite timestamps (e.g. [12:34]) for any claims derived from the meeting timeline.

Meeting Notes:
${input.notes || "None available."}

Transcript & Social Signals:
${formattedTranscript}

Query: ${input.query}
`
}

export type BuildMemoryChatPromptInput = {
  query: string
  memory: MemorySearchResult[]
}

export function buildMemoryChatPrompt(input: BuildMemoryChatPromptInput): string {
  let context = ""
  for (const res of input.memory) {
    const meetingTitle = typeof res.metadata.meetingTitle === "string" ? res.metadata.meetingTitle : res.meetingId
    context += `[Meeting: ${meetingTitle}] (${res.kind})\n${res.content}\n\n`
  }

  return `You are Granary, an AI meeting assistant. Answer the user's query using the following context from past meetings. 
If the context doesn't have the answer, say so. Do not make things up.
When referencing context, cite the Meeting Title.

Context:
${context}

Query: ${input.query}
`
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}
