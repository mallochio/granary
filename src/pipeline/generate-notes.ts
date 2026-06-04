import type { PresentationAnalysis } from "../domain/presentation"
import type { MeetingTimeline, SocialSignalTimelineEvent, TranscriptTimelineEvent } from "../domain/timeline"
import type { TranscriptSpeaker } from "../domain/transcript"
import type { VisualFramesManifest } from "../domain/visual-frame"
import type { MemorySearchResult } from "../memory/memory-store"
import { attachSignalsToTranscriptRows } from "./attach-transcript-signals"
import { frameImageFileName } from "./format-frame-id"
import { formatPresentationAnalysisForNotes } from "./format-presentation-for-notes"

export type BuildProductionNotesPromptInput = {
  meetingId: string
  title: string
  timeline: MeetingTimeline
  memory: MemorySearchResult[]
  speakers?: TranscriptSpeaker[]
  visualFrames?: VisualFramesManifest
  presentationAnalysis?: PresentationAnalysis
}

export function buildProductionNotesPrompt(input: BuildProductionNotesPromptInput): string {
  const transcriptEvents = input.timeline.events.filter((event): event is TranscriptTimelineEvent => event.type === "transcript")
  const socialEvents = input.timeline.events.filter((event): event is SocialSignalTimelineEvent => event.type === "social_signal")
  const speakerLabels = new Map((input.speakers ?? []).map((speaker) => [speaker.id, speaker.label]))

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
      const speakerLabel = speakerLabels.get(seg.speakerId) ?? seg.speakerId
      return `[${time}] ${speakerLabel}: ${seg.text} ${badges}`.trim()
    })
    .join("\n")

  const memoryContext = input.memory.map((m) => {
    const title = typeof m.metadata.meetingTitle === "string" ? m.metadata.meetingTitle : m.meetingId
    return `[Past Context: ${title} / ${m.kind}] ${m.content}`
  }).join("\n")

  const visualFramesContext = formatVisualFramesForPrompt(input.visualFrames)
  const presentationContext = formatPresentationAnalysisForNotes(input.presentationAnalysis)

  return `You are Granary, a local-first meeting intelligence assistant. Produce Granola-like notes, but richer: combine what was said from the Mistral diarized transcript with Interhuman video/social analysis signals, on-screen visual frames when available, and relevant past memory.

Meeting: ${input.title}

Source hierarchy:
- Transcript text is the factual source of truth for what participants said.
- Interhuman social/video signals are supporting evidence for engagement, hesitation, emphasis, or other nonverbal context.
- Multimodal presentation analysis describes slides and on-screen charts; metrics listed there were visible on screen, not verified documents.
- Visual frames are snapshots of what was visible on screen at a moment in time; treat them as illustrative evidence for slides, charts, or demos—not as verified documents.
- Past context can connect decisions and recurring themes across meetings, but must not override the current meeting.

Create concise, structured executive meeting notes grouped strictly by the following sections:
- Summary
- Decisions
- Action Items
- Risks & Blockers
- Social & Engagement Observations
- Presentation & Slides (when vision analysis is available)
- Relevant Past Context
- Open Questions

Rules:
1. Cite timestamps (e.g. [00:15]) for any claim derived from the current meeting.
2. Use cautious language for social signals (e.g. "Speaker A may have indicated hesitation"). Never state emotions as absolute facts.
3. Keep factual claims strictly separate from social interpretations.
4. Integrate any relevant past context to connect current decisions to past ones.
5. Write in a crisp chief-of-staff style: specific, skimmable, and useful for someone who missed the meeting.
6. If Interhuman signals are sparse or generic, say less about social observations rather than inventing meaning.
7. Prefer named speakers when labels are available; otherwise use speaker ids consistently.
8. Speaker labels may come from diarization defaults or user corrections; do not infer real names unless provided in the transcript metadata.
9. When discussing on-screen content (slides, charts, demos, shared documents), embed the matching visual frame using markdown: ![short caption](frames/f_00_15_200.jpg). Only use frame ids listed below; never invent frame ids.
10. Place visual embeds in Decisions, Action Items, or Risks when on-screen content supports a claim.
11. Use the Presentation & Slides section for chart/slide summaries from vision analysis; cite timestamps and embed frames when listed.

Mistral Transcript With Interhuman Signals Attached:
${formattedTranscript}

Available Visual Frames (meeting video snapshots):
${visualFramesContext}

Multimodal Presentation Analysis:
${presentationContext}

Relevant Past Context:
${memoryContext || "None found."}
`
}

function formatVisualFramesForPrompt(manifest: VisualFramesManifest | undefined): string {
  if (!manifest || manifest.frames.length === 0) {
    return "None extracted (audio-only meeting or no video frames)."
  }

  return manifest.frames
    .map((frame) => {
      const time = formatTime(frame.startMs)
      const caption = frame.caption ?? "No caption"
      const imagePath = `frames/${frameImageFileName(frame.id)}`
      return `- ${frame.id} @ ${time} (${frame.trigger}): ${caption}\n  Embed as: ![${caption}](${imagePath})`
    })
    .join("\n")
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}
