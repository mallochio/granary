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

  return buildModelWithScreen({ input, screen, scrollOffset, visibleLineCount })
}

function buildModelWithScreen(params: {
  input: {
    meeting: MeetingIndex
    artifacts?: MeetingArtifacts
    chatDraft?: string
    chatHistory?: ChatMessageLine[]
  }
  screen: MeetingScreen
  scrollOffset: number
  visibleLineCount: number
}): TuiModel {
  const { input, screen, scrollOffset, visibleLineCount } = params
  const panes: TuiModel["panes"] = []

  addHeaderPane(panes, input.meeting, screen)

  if (!input.artifacts) {
    panes.push({ title: "Status", lines: [`Run: granary process ${input.meeting.id} --demo`] })
    panes.push({ title: "Help", lines: MEETING_SHORTCUTS })
    return { title: input.meeting.title, panes }
  }

  const signalsById = buildSignalsById(input.artifacts)
  const events = extractFilteredEvents(input.artifacts)

  addTranscriptPaneIfVisible(panes, events, signalsById, screen, scrollOffset, visibleLineCount)
  addSocialPaneIfVisible(panes, events, signalsById, screen, scrollOffset, visibleLineCount)
  addNotesPaneIfVisible(panes, events, input.artifacts, screen)
  addChatPaneIfVisible(panes, input, screen, scrollOffset, visibleLineCount)
  addHelpPaneIfVisible(panes, screen)

  return { title: input.meeting.title, panes }
}

function addHeaderPane(panes: TuiModel["panes"], meeting: MeetingIndex, screen: MeetingScreen): void {
  const lines: string[] = [
    `Meeting: ${meeting.title}`,
    `Status: ${meeting.status}`,
    meeting.durationMs ? `Duration: ${formatDuration(meeting.durationMs)}` : "Duration: unknown",
  ]

  if (meeting.socialAnalysisPartial) lines.push("Social analysis: partial (some clips failed)")
  if (meeting.lastError) lines.push(`Last error (${meeting.lastError.stage}): ${meeting.lastError.message}`)

  panes.push({ title: `Screen: ${screen}`, lines })
}

function extractFilteredEvents(artifacts: MeetingArtifacts) {
  return {
    transcriptEvents: artifacts.timeline.events.filter((event): event is TranscriptTimelineEvent => event.type === "transcript"),
    socialEvents: artifacts.timeline.events.filter((event): event is SocialSignalTimelineEvent => event.type === "social_signal"),
    noteEvents: artifacts.timeline.events.filter((event): event is NoteTimelineEvent => event.type === "note"),
  }
}

function addTranscriptPaneIfVisible(
  panes: TuiModel["panes"],
  events: ReturnType<typeof extractFilteredEvents>,
  signalsById: Map<string, NormalizedSocialSignal>,
  screen: MeetingScreen,
  scrollOffset: number,
  visibleLineCount: number,
): void {
  if (screen !== "overview" && screen !== "transcript") return

  const attached = attachSignalsToTranscriptRows(
    events.transcriptEvents.map((row) => ({
      id: row.id,
      speakerId: row.speakerId ?? "unknown",
      startMs: row.startMs,
      endMs: row.endMs ?? row.startMs,
      text: row.text,
    })),
    events.socialEvents.map((signal) => ({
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
      linkedSignalIds: events.transcriptEvents.find((event) => event.id === row.id)?.linkedSignalIds ?? row.signalIds,
      signalsById,
    }),
  )

  panes.push({ title: "Transcript", lines: applyScrollWindow(transcriptLines, scrollOffset, visibleLineCount) })
}

function addSocialPaneIfVisible(
  panes: TuiModel["panes"],
  events: ReturnType<typeof extractFilteredEvents>,
  signalsById: Map<string, NormalizedSocialSignal>,
  screen: MeetingScreen,
  scrollOffset: number,
  visibleLineCount: number,
): void {
  if (screen !== "overview" && screen !== "social") return

  const socialLines = buildSocialLines(events.socialEvents, signalsById)
  panes.push({ title: "Social Signals", lines: applyScrollWindow(socialLines, scrollOffset, visibleLineCount) })
}

function buildSocialLines(
  socialEvents: SocialSignalTimelineEvent[],
  signalsById: Map<string, NormalizedSocialSignal>,
): string[] {
  if (socialEvents.length === 0) return ["No social signals."]

  return socialEvents.map((signal) => {
    const normalized = signalsById.get(signal.id)
    const badge = normalized ? formatSignalBadge(normalized) : signal.signal
    const rationale = signal.rationale ? ` — ${signal.rationale}` : ""
    return `${formatTime(signal.startMs)} ${signal.speakerId ?? "global"} [${badge}]${rationale}`
  })
}

function addNotesPaneIfVisible(
  panes: TuiModel["panes"],
  events: ReturnType<typeof extractFilteredEvents>,
  artifacts: MeetingArtifacts,
  screen: MeetingScreen,
): void {
  if (screen !== "overview" && screen !== "notes") return

  const notesLines = artifacts.notes ? artifacts.notes.split("\n") : ["No notes yet."]
  panes.push({ title: "Notes", lines: notesLines })

  const actionItems = events.noteEvents
    .filter((event) => event.section === "action_item")
    .map((event) => event.text)

  if (actionItems.length > 0) panes.push({ title: "Action Items", lines: actionItems })
}

function addChatPaneIfVisible(
  panes: TuiModel["panes"],
  input: {
    meeting: MeetingIndex
    chatDraft?: string
    chatHistory?: ChatMessageLine[]
  },
  screen: MeetingScreen,
  scrollOffset: number,
  visibleLineCount: number,
): void {
  if (screen !== "chat") return

  const historyLines = (input.chatHistory ?? []).map(
    (message) => `${message.role === "user" ? "You" : "Granary"}: ${message.content}`,
  )
  const draft = input.chatDraft?.length ? `> ${input.chatDraft}_` : "> Type your question and press Enter"

  panes.push({
    title: "Chat",
    lines: [...applyScrollWindow(historyLines, scrollOffset, visibleLineCount), "", draft],
  })
}

function addHelpPaneIfVisible(panes: TuiModel["panes"], screen: MeetingScreen): void {
  if (screen !== "help") return

  panes.push({ title: "Shortcuts", lines: MEETING_SHORTCUTS })
  panes.push({ title: "Social signal ethics", lines: ETHICS_PANEL_LINES })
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
