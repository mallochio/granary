import type { MeetingTimeline, TranscriptTimelineEvent } from "../domain/timeline"
import type { TranscriptSpeaker } from "../domain/transcript"
import type { MemorySearchResult } from "../memory/memory-store"
import { formatMmSs } from "../utils/format-mm-ss"

export type BuildProductionNotesPromptInput = {
  meetingId: string
  title: string
  timeline: MeetingTimeline
  memory: MemorySearchResult[]
  speakers?: TranscriptSpeaker[]
}

export function buildProductionNotesPrompt(input: BuildProductionNotesPromptInput): string {
  const transcriptEvents = input.timeline.events.filter((event): event is TranscriptTimelineEvent => event.type === "transcript")
  const speakerLabels = new Map((input.speakers ?? []).map((speaker) => [speaker.id, speaker.label]))

  const formattedTranscript = transcriptEvents
    .map((seg) => {
      const speakerId = seg.speakerId ?? "unknown"
      const speakerLabel = speakerLabels.get(speakerId) ?? speakerId
      return `[${formatMmSs(seg.startMs)}] ${speakerLabel}: ${seg.text}`
    })
    .join("\n")

  const memoryContext = input.memory.map((m) => {
    const title = typeof m.metadata.meetingTitle === "string" ? m.metadata.meetingTitle : m.meetingId
    return `[Past Context: ${title} / ${m.kind}] ${m.content}`
  }).join("\n")

  return `You are Granary, a local-first meeting intelligence assistant. Produce Granola-like notes, but richer: combine what was said from the Mistral diarized transcript with relevant past memory.

Meeting: ${input.title}

Source hierarchy:
- Transcript text is the factual source of truth for what participants said.
- Past context can connect decisions and recurring themes across meetings, but must not override the current meeting.

Create concise, structured executive meeting notes grouped strictly by the following sections:
- Summary
- Decisions
- Action Items
- Risks & Blockers
- Relevant Past Context
- Open Questions

Rules:
1. Cite timestamps (e.g. [00:15]) for any claim derived from the current meeting.
2. Integrate any relevant past context to connect current decisions to past ones.
3. Write in a crisp chief-of-staff style: specific, skimmable, and useful for someone who missed the meeting.
4. Prefer named speakers when labels are available; otherwise use speaker ids consistently.
5. Speaker labels may come from diarization defaults or user corrections; do not infer real names unless provided in the transcript metadata.

Mistral Transcript:
${formattedTranscript}

Relevant Past Context:
${memoryContext || "None found."}
`
}
