import { t, bold, dim, fg, type StyledText } from "@opentui/core"

import type { MeetingIndex, MeetingArtifacts } from "../storage/file-meeting-store"
import type { NoteTimelineEvent, SocialSignalTimelineEvent, TranscriptTimelineEvent } from "../domain/timeline"
import type { NormalizedSocialSignal } from "../domain/social-signal"
import { attachSignalsToTranscriptRows } from "../pipeline/attach-transcript-signals"
import { formatSignalBadge, formatTranscriptLineWithSignals } from "./format-signal-badge"
import { applyScrollWindow } from "./apply-scroll-window"
import { ETHICS_PANEL_LINES } from "./ethics-panel"
import { GranaryTheme, statusColor, statusLabel } from "./granary-tui-theme"
import type { InteractiveSessionState } from "./interactive-session"
import {
  type ChatMessageLine,
  type MeetingScreen,
  MEETING_SCREEN_ORDER,
  MEETING_SHORTCUTS,
} from "./meeting-app-model"

export type RichContentLine = { text: StyledText | string; kind?: "heading" | "body" | "muted" | "quote" }

export type RichTab = { id: MeetingScreen | "meetings"; label: string; description: string }

export type RichLibraryItem = {
  name: string
  description: string
  value: number
}

export type RichTuiView = {
  kind: "meetings_list" | "meeting_detail"
  brandTitle: string
  subtitle: string
  statusBadge?: StyledText | string
  tabs: RichTab[]
  activeTabIndex: number
  content: RichContentLine[]
  footer: string
  scrollOffset: number
  thinking?: boolean
  /** Populated in library mode for SelectRenderable + keyboard sync */
  libraryItems?: RichLibraryItem[]
  librarySelectedIndex?: number
}

const SCREEN_TABS: RichTab[] = [
  { id: "overview", label: "Overview", description: "Summary and highlights" },
  { id: "transcript", label: "Transcript", description: "Speaker turns with signals" },
  { id: "social", label: "Social", description: "Emotional / engagement cues" },
  { id: "notes", label: "Notes", description: "Generated meeting notes" },
  { id: "chat", label: "Chat", description: "Ask Granary about this meeting" },
  { id: "help", label: "Help", description: "Shortcuts and ethics" },
]

export function buildRichMeetingsListView(input: {
  meetings: Array<{ id: string; title: string; status: string }>
  selectedIndex: number
}): RichTuiView {
  const content: RichContentLine[] = [
    {
      kind: "heading",
      text: t`${bold(fg(GranaryTheme.accent)("Meetings"))}`,
    },
    { kind: "muted", text: dim("Select a meeting and press Enter to open.") },
    { text: "" },
  ]

  if (input.meetings.length === 0) {
    content.push({
      kind: "body",
      text: t`${fg(GranaryTheme.textMuted)("No meetings yet. Run: granary import <media-path>")}`,
    })
  } else {
    for (const [index, meeting] of input.meetings.entries()) {
      const selected = index === input.selectedIndex
      const marker = selected ? fg(GranaryTheme.accent)("▸ ") : dim("  ")
      const title = selected
        ? bold(fg(GranaryTheme.text)(meeting.title))
        : fg(GranaryTheme.textMuted)(meeting.title)
      const badge = fg(statusColor(meeting.status))(statusLabel(meeting.status))
      content.push({
        kind: selected ? "heading" : "body",
        text: t`${marker}${title}  ${badge}`,
      })
    }
  }

  return {
    kind: "meetings_list",
    brandTitle: "GRANARY",
    subtitle: "Meeting archive",
    tabs: [{ id: "meetings", label: "Library", description: "All meetings" }],
    activeTabIndex: 0,
    content,
    footer: "↑↓ or click  Enter open  q quit",
    scrollOffset: 0,
    libraryItems: input.meetings.map((meeting, index) => ({
      name: meeting.title,
      description: statusLabel(meeting.status),
      value: index,
    })),
    librarySelectedIndex: input.selectedIndex,
  }
}

export function tabIndexForScreen(screen: MeetingScreen): number {
  const index = MEETING_SCREEN_ORDER.indexOf(screen)
  return index >= 0 ? index : 0
}

export function screenAtTabIndex(index: number): MeetingScreen {
  return MEETING_SCREEN_ORDER[index] ?? "overview"
}

export function buildRichMeetingDetailView(input: {
  meeting: MeetingIndex
  artifacts?: MeetingArtifacts
  screen: MeetingScreen
  scrollOffset: number
  chatDraft?: string
  chatHistory?: ChatMessageLine[]
  visibleLineCount?: number
  thinking?: boolean
}): RichTuiView {
  const screen = input.screen
  const scrollOffset = input.scrollOffset
  const visibleLineCount = input.visibleLineCount ?? 200
  const activeTabIndex = Math.max(0, MEETING_SCREEN_ORDER.indexOf(screen))
  const content: RichContentLine[] = []
  const signalsById = buildSignalsById(input.artifacts)

  content.push({
    kind: "heading",
    text: t`${bold(fg(GranaryTheme.text)(input.meeting.title))}`,
  })
  const durationSuffix = input.meeting.durationMs ? ` · ${formatDuration(input.meeting.durationMs)}` : ""
  content.push({
    kind: "muted",
    text: `ID ${input.meeting.id} · ${statusLabel(input.meeting.status)}${durationSuffix}`,
  })

  if (input.meeting.socialAnalysisPartial) {
    content.push({
      kind: "muted",
      text: fg(GranaryTheme.warning)("Social analysis partial — some clips failed"),
    })
  }
  if (input.meeting.lastError) {
    content.push({
      kind: "body",
      text: fg(GranaryTheme.error)(`Error (${input.meeting.lastError.stage}): ${input.meeting.lastError.message}`),
    })
  }

  content.push({ text: "" })

  if (!input.artifacts) {
    content.push({
      kind: "body",
      text: t`${fg(GranaryTheme.accent)("→")} Run ${bold(`granary process ${input.meeting.id} --demo`)}`,
    })
    return finishDetailView(input, content, activeTabIndex)
  }

  const transcriptEvents = input.artifacts.timeline.events.filter(
    (e): e is TranscriptTimelineEvent => e.type === "transcript",
  )
  const socialEvents = input.artifacts.timeline.events.filter(
    (e): e is SocialSignalTimelineEvent => e.type === "social_signal",
  )
  const noteEvents = input.artifacts.timeline.events.filter((e): e is NoteTimelineEvent => e.type === "note")

  if (screen === "overview" || screen === "transcript") {
    content.push({ kind: "heading", text: t`${bold(fg(GranaryTheme.accentSoft)("Transcript"))}` })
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
    const lines = attached.map((row) =>
      formatTranscriptLineWithSignals({
        startMs: row.startMs,
        speakerId: row.speakerId,
        text: row.text,
        linkedSignalIds:
          transcriptEvents.find((event) => event.id === row.id)?.linkedSignalIds ?? row.signalIds,
        signalsById,
      }),
    )
    for (const line of applyScrollWindow(lines, scrollOffset, visibleLineCount)) {
      content.push({ kind: "body", text: fg(GranaryTheme.text)(line) })
    }
    if (lines.length === 0) content.push({ kind: "muted", text: dim("No transcript segments.") })
  }

  if (screen === "overview" || screen === "social") {
    content.push({ kind: "heading", text: t`${bold(fg(GranaryTheme.socialBadge)("Social signals"))}` })
    const socialLines =
      socialEvents.length > 0
        ? socialEvents.map((signal) => {
            const normalized = signalsById.get(signal.id)
            const badge = normalized ? formatSignalBadge(normalized) : signal.signal
            return `${formatTime(signal.startMs)} ${signal.speakerId ?? "global"} [${badge}]${
              signal.rationale ? ` — ${signal.rationale}` : ""
            }`
          })
        : ["No social signals."]
    for (const line of applyScrollWindow(socialLines, scrollOffset, visibleLineCount)) {
      content.push({ kind: "body", text: fg(GranaryTheme.textMuted)(line) })
    }
  }

  if (screen === "overview" || screen === "notes") {
    content.push({ kind: "heading", text: t`${bold(fg(GranaryTheme.accent)("Notes"))}` })
    const noteLines = input.artifacts.notes ? input.artifacts.notes.split("\n") : ["No notes yet."]
    for (const line of noteLines) {
      content.push({ kind: "quote", text: fg(GranaryTheme.text)(line) })
    }
    const actionItems = noteEvents.filter((e) => e.section === "action_item").map((e) => e.text)
    if (actionItems.length > 0) {
      content.push({ kind: "heading", text: t`${bold("Action items")}` })
      for (const item of actionItems) {
        content.push({ kind: "body", text: t`${fg(GranaryTheme.accent)("•")} ${item}` })
      }
    }
  }

  if (screen === "chat") {
    content.push({ kind: "heading", text: t`${bold(fg(GranaryTheme.chatAssistant)("Conversation"))}` })
    const history = input.chatHistory ?? []
    if (history.length === 0) {
      content.push({ kind: "muted", text: dim("Ask about decisions, risks, or follow-ups from this meeting.") })
    }
    for (const message of applyScrollWindow(history, scrollOffset, visibleLineCount)) {
      const label = message.role === "user" ? "You" : "Granary"
      const color = message.role === "user" ? GranaryTheme.chatUser : GranaryTheme.chatAssistant
      content.push({
        kind: "body",
        text: t`${bold(fg(color)(`${label}`))}  ${message.content}`,
      })
    }
    const draft = input.chatDraft?.length ? input.chatDraft : ""
    content.push({ text: "" })
    content.push({
      kind: "muted",
      text: dim("Use the input bar below to ask Granary about this meeting."),
    })
  }

  if (screen === "help") {
    content.push({ kind: "heading", text: t`${bold("Shortcuts")}` })
    for (const line of MEETING_SHORTCUTS) {
      content.push({ kind: "muted", text: dim(line) })
    }
    content.push({ text: "" })
    content.push({ kind: "heading", text: t`${bold("Social signal ethics")}` })
    for (const line of ETHICS_PANEL_LINES) {
      content.push({ kind: "quote", text: fg(GranaryTheme.textMuted)(line) })
    }
  }

  return finishDetailView(input, content, activeTabIndex)
}

function finishDetailView(
  input: {
    meeting: MeetingIndex
    screen: MeetingScreen
    scrollOffset: number
    chatDraft?: string
    thinking?: boolean
  },
  content: RichContentLine[],
  activeTabIndex: number,
): RichTuiView {
  const footers: Record<MeetingScreen, string> = {
    overview: "1-6 tabs  t/n/s/c jump  click tabs  b back  q quit",
    transcript: "j/k scroll  1-6 tabs  b back  q quit",
    social: "j/k scroll  1-6 tabs  b back  q quit",
    notes: "j/k scroll  1-6 tabs  b back  q quit",
    chat: "Enter send  1-6 tabs  b back  q quit",
    help: "? help  1-6 tabs  b back  q quit",
  }

  return {
    kind: "meeting_detail",
    brandTitle: "GRANARY",
    subtitle: input.meeting.title,
    statusBadge: fg(statusColor(input.meeting.status))(statusLabel(input.meeting.status)),
    tabs: SCREEN_TABS,
    activeTabIndex,
    content,
    footer: footers[input.screen],
    scrollOffset: input.scrollOffset ?? 0,
    thinking: input.thinking,
  }
}

export function buildRichTuiViewFromSession(input: {
  state: InteractiveSessionState
  meetings: Array<{ id: string; title: string; status: string }>
  meeting?: MeetingIndex
  artifacts?: MeetingArtifacts
  chatHistory: ChatMessageLine[]
  thinking?: boolean
}): RichTuiView {
  if (input.state.mode === "meetings_list") {
    return buildRichMeetingsListView({
      meetings: input.meetings,
      selectedIndex: input.state.selectedMeetingIndex,
    })
  }
  if (!input.meeting) {
    return buildRichMeetingsListView({ meetings: input.meetings, selectedIndex: 0 })
  }
  return buildRichMeetingDetailView({
    meeting: input.meeting,
    artifacts: input.artifacts,
    screen: input.state.screen,
    scrollOffset: input.state.scrollOffset,
    chatDraft: input.state.chatDraft,
    chatHistory: input.chatHistory,
    thinking: input.thinking,
  })
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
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
