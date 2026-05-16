import type { SpeakerTranscript } from "./process-meeting"
import type { NormalizedSocialSignal } from "./remap-social-signals"
import type { MemorySearchResult } from "../memory/memory-store"

export function buildProductionNotesPrompt(input: {
  title: string
  transcript: SpeakerTranscript
  socialSignals: NormalizedSocialSignal[]
  memory: MemorySearchResult[]
}): string {
  const signalById = new Map(input.socialSignals.map((s) => [s.id, s]))
  
  const formattedTranscript = input.transcript.segments.map(seg => {
    const time = formatTime(seg.startMs)
    const speaker = input.transcript.speakers.find(s => s.id === seg.speakerId)?.label ?? seg.speakerId
    
    const relevantSignals = input.socialSignals
      .filter(s => s.startMs <= seg.endMs && s.endMs >= seg.startMs)
      .map(s => `[${s.signal}]`)
      .join(" ")

    return `[${time}] ${speaker}: ${seg.text} ${relevantSignals}`
  }).join("\n")

  const memoryContext = input.memory.map(m => `[Past Context: ${m.meetingId} / ${m.kind}] ${m.content}`).join("\n")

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
