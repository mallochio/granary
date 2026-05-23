import type { TuiModel } from "./open-tui-app"
import type { MeetingIndex, MeetingArtifacts } from "../storage/file-meeting-store"
import type { NoteTimelineEvent, SocialSignalTimelineEvent, TranscriptTimelineEvent } from "../domain/timeline"
import { attachSignalsToTranscriptRows } from "../pipeline/attach-transcript-signals"

export type MeetingScreen = "overview" | "transcript" | "social" | "notes" | "chat" | "help"

export const MEETING_SCREEN_ORDER: MeetingScreen[] = ["overview", "transcript", "social", "notes", "chat", "help"]

export const MEETING_SHORTCUTS = [
  "m meetings  v overview  t transcript  s social  n notes  c chat",
  "? help  j/k move  p process  r rename speaker  q quit",
]

export function createMeetingAppModel(input: {
  meeting: MeetingIndex
  artifacts?: MeetingArtifacts
  activeScreen?: MeetingScreen
}): TuiModel {
  const screen = input.activeScreen ?? "overview"
  const panes: TuiModel["panes"] = []

  panes.push({
    title: `Screen: ${screen}`,
    lines: [
      `Meeting: ${input.meeting.title}`,
      `Status: ${input.meeting.status}`,
      input.meeting.durationMs ? `Duration: ${formatDuration(input.meeting.durationMs)}` : "Duration: unknown",
      ...(input.meeting.socialAnalysisPartial ? ["Social analysis: partial (some clips failed)"] : []),
      ...(input.meeting.lastError ? [`Last error (${input.meeting.lastError.stage}): ${input.meeting.lastError.message}`] : []),
    ],
  })

  if (!input.artifacts) {
    panes.push({
      title: "Status",
      lines: [`Run: granary process ${input.meeting.id} --demo`],
    })
    panes.push({ title: "Help", lines: MEETING_SHORTCUTS })
    return { title: input.meeting.title, panes }
  }

  const transcriptEvents = input.artifacts.timeline.events.filter((event): event is TranscriptTimelineEvent => event.type === "transcript")
  const socialEvents = input.artifacts.timeline.events.filter((event): event is SocialSignalTimelineEvent => event.type === "social_signal")
  const noteEvents = input.artifacts.timeline.events.filter((event): event is NoteTimelineEvent => event.type === "note")

  if (screen === "overview" || screen === "transcript") {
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
    panes.push({
      title: "Transcript",
      lines: attached.map((row) => {
        const badges = row.signalLabels.map((signal) => `[${signal}]`).join(" ")
        return `${formatTime(row.startMs)} ${row.speakerId}: ${row.text}${badges ? ` ${badges}` : ""}`
      }),
    })
  }

  if (screen === "overview" || screen === "social") {
    panes.push({
      title: "Social Signals",
      lines: socialEvents.length > 0
        ? socialEvents.map((signal) => `${formatTime(signal.startMs)} ${signal.speakerId ?? "global"} [${signal.signal}]`)
        : ["No social signals."],
    })
  }

  if (screen === "overview" || screen === "notes") {
    panes.push({
      title: "Notes",
      lines: input.artifacts.notes ? input.artifacts.notes.split("\n") : ["No notes yet."],
    })
    const actionItems = noteEvents.filter((event) => event.section === "action_item").map((event) => event.text)
    if (actionItems.length > 0) panes.push({ title: "Action Items", lines: actionItems })
  }

  if (screen === "chat") {
    panes.push({
      title: "Chat",
      lines: [
        "Use: granary chat <meeting-id> \"your question\"",
        "Cross-meeting: granary chat --all \"question\"",
      ],
    })
  }

  if (screen === "help") {
    panes.push({ title: "Shortcuts", lines: MEETING_SHORTCUTS })
  }

  return { title: input.meeting.title, panes }
}

export function getNextMeetingScreen(current: MeetingScreen, direction: 1 | -1): MeetingScreen {
  const index = MEETING_SCREEN_ORDER.indexOf(current)
  const next = (index + direction + MEETING_SCREEN_ORDER.length) % MEETING_SCREEN_ORDER.length
  return MEETING_SCREEN_ORDER[next]
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}

function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / 60_000)
  const seconds = Math.floor((ms % 60_000) / 1000)
  return `${minutes}:${seconds.toString().padStart(2, "0")}`
}
