import type { MeetingTimeline, SocialSignalTimelineEvent, TranscriptTimelineEvent } from "../domain/timeline"
import type { MemorySearchResult } from "../memory/memory-store"
import { attachSignalsToTranscriptRows } from "./attach-transcript-signals"

export type BuildProductionNotesPromptInput = {
  meetingId: string
  title: string
  timeline: MeetingTimeline
  memory: MemorySearchResult[]
}

export function buildProductionNotesPrompt(input: BuildProductionNotesPromptInput): string {
  const transcriptEvents = input.timeline.events.filter((event): event is TranscriptTimelineEvent => event.type === "transcript")
  const socialEvents = input.timeline.events.filter((event): event is SocialSignalTimelineEvent => event.type === "social_signal")

  const attached = attachSignalsToTranscriptRows(
    transcriptEvents.map((seg) => ({
      id: seg.id,
      speakerId: seg.speakerId ?? "unknown",
      startMs: seg.startMs,
      endMs: seg.endMs ?? seg.startMs,
      text: seg.text,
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
      return `[${time}] ${seg.speakerId}: ${seg.text} ${badges}`.trim()
    })
    .join("\n")

  const memoryContext = input.memory.map((m) => {
    const title = typeof m.metadata.meetingTitle === "string" ? m.metadata.meetingTitle : m.meetingId
    return `[Past Context: ${title} / ${m.kind}] ${m.content}`
  }).join("\n")

  return `You are a terminal-native meeting assistant.

Meeting: ${input.title}

Create concise, structured meeting notes grouped strictly by the following sections:
- Summary
- Decisions
- Action Items
- Risks & Blockers
- Social & Engagement Observations
- Relevant Past Context
- Open Questions

Rules:
1. Cite timestamps (e.g. [00:15]) for any claim derived from the current meeting.
2. Use cautious language for social signals (e.g. "Speaker A may have indicated hesitation"). Never state emotions as absolute facts.
3. Keep factual claims strictly separate from social interpretations.
4. Integrate any relevant past context to connect current decisions to past ones.

Transcript & Social Signals:
${formattedTranscript}

Relevant Past Context:
${memoryContext || "None found."}
`
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}
