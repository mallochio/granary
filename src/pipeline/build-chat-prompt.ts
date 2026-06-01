import type { MeetingTimeline, SocialSignalTimelineEvent, TranscriptTimelineEvent } from "../domain/timeline"
import type { MemorySearchResult } from "../memory/memory-store"
import type { ChatMessageLine } from "../tui/meeting-app-model"
import { attachSignalsToTranscriptRows } from "./attach-transcript-signals"

export const DEFAULT_CHAT_SYSTEM_PROMPT =
  "You are Granary, an AI meeting assistant. Answer using only the provided meeting context and conversation history. When referencing meeting content, always cite timestamps in [MM:SS] format (e.g. [12:34]). If the context doesn't have the answer, say so. Do not make things up."

export type BuildMeetingChatPromptInput = {
  meeting: { id: string; title: string }
  timeline: MeetingTimeline
  notes?: string
  query: string
  history?: ChatMessageLine[]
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

  return `Answer the user's query using the following context from the meeting "${input.meeting.title}".
You must cite timestamps in [MM:SS] format (e.g. [12:34]) for any claims derived from the meeting timeline.

Conversation so far:
${formatChatHistory(input.history)}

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
  history?: ChatMessageLine[]
}

export function buildMemoryChatPrompt(input: BuildMemoryChatPromptInput): string {
  let context = ""
  for (const res of input.memory) {
    const meetingTitle = typeof res.metadata.meetingTitle === "string" ? res.metadata.meetingTitle : res.meetingId
    const timestamp = res.startMs != null ? `[${formatTime(res.startMs)}] ` : ""
    const speaker = res.speakerId ? `${res.speakerId}: ` : ""
    context += `[Meeting: ${meetingTitle}] (${res.kind})\n${timestamp}${speaker}${res.content}\n\n`
  }

  return `Answer the user's query using the following context from past meetings. When referencing meeting content, cite timestamps in [MM:SS] format (e.g. [12:34]) and include the meeting title when spanning multiple meetings.

Conversation so far:
${formatChatHistory(input.history)}

Context:
${context}

Query: ${input.query}
`
}

function formatChatHistory(history: ChatMessageLine[] = []): string {
  if (!history.length) return "None yet."
  return history.slice(-10).map((message) => {
    const label = message.role === "user" ? "User" : "Granary"
    return `${label}: ${message.content}`
  }).join("\n")
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}
