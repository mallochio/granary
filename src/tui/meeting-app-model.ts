import type { NormalizedSocialSignal } from "../domain/social-signal"
import type { NoteTimelineEvent, SocialSignalTimelineEvent, TranscriptTimelineEvent } from "../domain/timeline"
import { attachSignalsToTranscriptRows } from "../pipeline/attach-transcript-signals"
import type { MeetingArtifacts, MeetingIndex } from "../storage/file-meeting-store"
import { applyScrollWindow } from "./apply-scroll-window"
import { ETHICS_PANEL_LINES } from "./ethics-panel"
import { formatSignalBadge, formatTranscriptLineWithSignals } from "./format-signal-badge"
import type { TuiModel } from "./open-tui-app"

export type MeetingScreen = "overview" | "transcript" | "social" | "notes" | "chat" | "help"

export const MEETING_SCREEN_ORDER: MeetingScreen[] = ["overview", "transcript", "social", "notes", "chat", "help"]

export const MEETING_SHORTCUTS = [
  "m meetings  v overview  t transcript  s social  n notes  c chat",
  "? help  j/k move  p process  r rename speaker  q quit",
]

import type { ChatSource } from "../cli/run-granary-chat"

export type ChatMessageLine = {
  role: "user" | "assistant"
  content: string
  sources?: ChatSource[]
}

export function createMeetingAppModel(input: {
  meeting: MeetingIndex
  artifacts?: MeetingArtifacts
  activeScreen?: MeetingScreen
  scrollOffset?: number
  chatDraft?: string
  chatHistory?: ChatMessageLine[]
  visibleLineCount?: number
}): TuiModel {
  const screen = input.activeScreen ?? "overview"
  const scrollOffset = input.scrollOffset ?? 0
  const visibleLineCount = input.visibleLineCount ?? 40
  const panes: TuiModel["panes"] = []
  const signalsById = buildSignalsById(input.artifacts)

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
    const transcriptLines = attached.map((row) =>
      formatTranscriptLineWithSignals({
        startMs: row.startMs,
        speakerId: row.speakerId,
        text: row.text,
        linkedSignalIds: transcriptEvents.find((event) => event.id === row.id)?.linkedSignalIds ?? row.signalIds,
        signalsById,
      }),
    )
    panes.push({
      title: "Transcript",
      lines: applyScrollWindow(transcriptLines, scrollOffset, visibleLineCount),
    })
  }

  if (screen === "overview" || screen === "social") {
    const socialLines = socialEvents.length > 0
      ? socialEvents.map((signal) => {
          const normalized = signalsById.get(signal.id)
          const badge = normalized ? formatSignalBadge(normalized) : signal.signal
          return `${formatTime(signal.startMs)} ${signal.speakerId ?? "global"} [${badge}]${signal.rationale ? ` — ${signal.rationale}` : ""}`
        })
      : ["No social signals."]
    panes.push({
      title: "Social Signals",
      lines: applyScrollWindow(socialLines, scrollOffset, visibleLineCount),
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
    const historyLines = (input.chatHistory ?? []).flatMap((message) => [
      `${message.role === "user" ? "You" : "Granary"}: ${message.content}`,
    ])
    const draft = input.chatDraft?.length ? `> ${input.chatDraft}_` : "> Type your question and press Enter"
    panes.push({
      title: "Chat",
      lines: [
        ...applyScrollWindow(historyLines, scrollOffset, visibleLineCount),
        "",
        draft,
      ],
    })
  }

  if (screen === "help") {
    panes.push({ title: "Shortcuts", lines: MEETING_SHORTCUTS })
    panes.push({ title: "Social signal ethics", lines: ETHICS_PANEL_LINES })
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

function buildSignalsById(artifacts?: MeetingArtifacts): Map<string, NormalizedSocialSignal> {
  const map = new Map<string, NormalizedSocialSignal>()
  for (const signal of artifacts?.social?.signals ?? []) {
    map.set(signal.id, signal)
  }
  for (const event of artifacts?.timeline?.events ?? []) {
    if (event.type !== "social_signal") continue
    map.set(event.id, {
      id: event.id,
      sourceClipId: event.id,
      signal: event.signal,
      startMs: event.startMs,
      endMs: event.endMs ?? event.startMs,
      clipStartMs: event.startMs,
      clipEndMs: event.endMs ?? event.startMs,
      meetingStartMs: event.startMs,
      meetingEndMs: event.endMs ?? event.startMs,
      probability: event.probability ?? "medium",
      speakerId: event.speakerId,
      attribution: { type: "single_speaker_clip", confidence: 0.5 },
    })
  }
  return map
}
