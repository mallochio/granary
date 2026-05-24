import { bold, dim, fg, t } from "@opentui/core"

import type { ChatScope } from "../chat-scope"
import type { NormalizedSocialSignal } from "../domain/social-signal"
import type { NoteTimelineEvent, SocialSignalTimelineEvent, TranscriptTimelineEvent } from "../domain/timeline"
import { attachSignalsToTranscriptRows } from "../pipeline/attach-transcript-signals"
import type { MeetingArtifacts, MeetingIndex } from "../storage/file-meeting-store"
import { applyScrollWindow } from "./apply-scroll-window"
import { ETHICS_PANEL_LINES } from "./ethics-panel"
import { formatSignalBadge, formatTranscriptLineWithSignals } from "./format-signal-badge"
import { GranaryTheme, statusColor, statusLabel } from "./granary-tui-theme"
import { ledgerRule, styleSocialLine, styleTranscriptLine } from "./ledger-decoration"
import type { ChatMessageLine, MeetingScreen } from "./meeting-app-model"
import { MEETING_SCREEN_ORDER, MEETING_SHORTCUTS } from "./meeting-app-model"
import { renderNotesMarkdownLines } from "./render-notes-markdown"
import type { RichLine, RichTab, RichTuiView } from "./rich-tui-types"

export type DetailViewInput = {
  meeting: MeetingIndex
  artifacts?: MeetingArtifacts
  screen: MeetingScreen
  scrollOffset: number
  chatHistory?: ChatMessageLine[]
  chatScope?: ChatScope
  visibleLineCount?: number
  thinking?: boolean
}

const SCREEN_TABS: RichTab[] = [
  { id: "overview", label: "Overview", description: "Summary and highlights" },
  { id: "transcript", label: "Transcript", description: "Speaker turns with signals" },
  { id: "social", label: "Social", description: "Emotional / engagement cues" },
  { id: "notes", label: "Notes", description: "Generated meeting notes" },
  { id: "chat", label: "Chat", description: "Ask Granary about this meeting" },
  { id: "help", label: "Help", description: "Shortcuts and ethics" },
]

export function buildRichMeetingDetailView(input: DetailViewInput): RichTuiView {
  const screen = input.screen
  const scroll = input.scrollOffset
  const visible = input.visibleLineCount ?? 200
  const tabIndex = Math.max(0, MEETING_SCREEN_ORDER.indexOf(screen))
  const content: RichLine[] = []
  const signals = buildSignalsById(input.artifacts)

  appendHeader(content, input.meeting)
  if (!input.artifacts) {
    const cmd = `granary process ${input.meeting.id} --demo`
    content.push({
      kind: "body",
      text: t`${fg(GranaryTheme.accent)("→")} Run ${bold(cmd)}`,
    })
    return finishDetail(input, content, tabIndex)
  }

  const transcript = input.artifacts.timeline.events.filter((e): e is TranscriptTimelineEvent => e.type === "transcript")
  const social = input.artifacts.timeline.events.filter((e): e is SocialSignalTimelineEvent => e.type === "social_signal")
  const notes = input.artifacts.timeline.events.filter((e): e is NoteTimelineEvent => e.type === "note")

  if (screen === "overview" || screen === "transcript") {
    appendTranscript(content, transcript, social, signals, scroll, visible)
  }
  if (screen === "overview" || screen === "social") {
    appendSocial(content, input.meeting, social, signals, scroll, visible, screen)
  }
  if (screen === "overview" || screen === "notes") {
    appendNotes(content, input.artifacts.notes, notes)
  }
  if (screen === "chat") appendChat(content, input.chatHistory ?? [], input.chatScope ?? "meeting")
  if (screen === "help") appendHelp(content)

  return finishDetail(input, content, tabIndex)
}

function appendHeader(content: RichLine[], meeting: MeetingIndex) {
  content.push({ kind: "heading", text: t`${bold(fg(GranaryTheme.text)(meeting.title))}` })
  const duration = meeting.durationMs ? ` · ${formatDuration(meeting.durationMs)}` : ""
  content.push({ kind: "muted", text: `ID ${meeting.id} · ${statusLabel(meeting.status)}${duration}` })
  if (meeting.socialAnalysisPartial) {
    content.push({
      kind: "muted",
      text: t`${fg(GranaryTheme.warning)("Social analysis partial — some clips failed")}`,
    })
  }
  if (meeting.lastError) {
    content.push({
      kind: "body",
      text: fg(GranaryTheme.error)(`Error (${meeting.lastError.stage}): ${meeting.lastError.message}`),
    })
  }
  content.push({ kind: "muted", text: ledgerRule() }, { text: "" })
}

function appendTranscript(
  content: RichLine[],
  transcript: TranscriptTimelineEvent[],
  social: SocialSignalTimelineEvent[],
  signals: Map<string, NormalizedSocialSignal>,
  scroll: number,
  visible: number,
) {
  content.push({ kind: "heading", text: t`${bold(fg(GranaryTheme.accentSoft)("Transcript"))}` })
  const attached = attachSignalsToTranscriptRows(
    transcript.map((row) => ({
      id: row.id,
      speakerId: row.speakerId ?? "unknown",
      startMs: row.startMs,
      endMs: row.endMs ?? row.startMs,
      text: row.text,
    })),
    social.map((signal) => ({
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
      linkedSignalIds: transcript.find((event) => event.id === row.id)?.linkedSignalIds ?? row.signalIds,
      signalsById: signals,
    }),
  )
  for (const line of applyScrollWindow(lines, scroll, visible)) {
    content.push({ kind: "body", text: styleTranscriptLine(line) })
  }
  if (lines.length === 0) content.push({ kind: "muted", text: dim("No transcript segments.") })
}

function appendSocial(
  content: RichLine[],
  meeting: MeetingIndex,
  social: SocialSignalTimelineEvent[],
  signals: Map<string, NormalizedSocialSignal>,
  scroll: number,
  visible: number,
  screen: MeetingScreen,
) {
  content.push({ kind: "heading", text: t`${bold(fg(GranaryTheme.socialBadge)("Social signals"))}` })
  if (meeting.socialAnalysisPartial && screen === "social") {
    content.push({
      kind: "body",
      text: fg(GranaryTheme.warning)(
        "◆ Partial analysis — some clips failed. Treat signals as indicative, not definitive.",
      ),
    })
    content.push({ text: "" })
  }
  const lines =
    social.length > 0
      ? social.map((signal) => {
          const normalized = signals.get(signal.id)
          const badge = normalized ? formatSignalBadge(normalized) : signal.signal
          return `${formatTime(signal.startMs)} ${signal.speakerId ?? "global"} [${badge}]${
            signal.rationale ? ` — ${signal.rationale}` : ""
          }`
        })
      : ["No social signals."]
  for (const line of applyScrollWindow(lines, scroll, visible)) {
    content.push({ kind: "body", text: styleSocialLine(line) })
  }
}

function appendNotes(content: RichLine[], markdown: string | undefined, noteEvents: NoteTimelineEvent[]) {
  content.push({ kind: "heading", text: t`${bold(fg(GranaryTheme.accent)("Notes"))}` })
  if (markdown) {
    for (const line of renderNotesMarkdownLines(markdown)) content.push(line)
  } else {
    content.push({ kind: "muted", text: dim("No notes yet.") })
  }
  const actions = noteEvents.filter((e) => e.section === "action_item").map((e) => e.text)
  if (actions.length === 0) return
  content.push({ kind: "heading", text: t`${bold("Action items")}` })
  for (const item of actions) {
    content.push({ kind: "body", text: t`${fg(GranaryTheme.accent)("•")} ${item}` })
  }
}

function appendChat(content: RichLine[], history: ChatMessageLine[], scope: ChatScope) {
  content.push({ kind: "heading", text: t`${bold(fg(GranaryTheme.chatAssistant)("Conversation"))}` })

  const scopeText =
    scope === "all"
      ? "Scope: All meetings (/all … or press a)"
      : "Scope: This meeting (press a for all meetings)"
  content.push({ kind: "muted", text: dim(scopeText) })

  if (history.length === 0) {
    const emptyText =
      scope === "all"
        ? "Ask across all indexed meetings — decisions, themes, follow-ups."
        : "Ask about decisions, risks, or follow-ups from this meeting."
    content.push({ kind: "muted", text: dim(emptyText) })
  }

  for (const [i, message] of history.entries()) {
    if (i > 0) content.push({ kind: "muted", text: ledgerRule(28) })
    appendChatMessage(content, message)
  }

  const footerHint =
    scope === "all"
      ? "Input bar: ask across meetings, or prefix /all …"
      : "Input bar: ask about this meeting, /all …, or press a for all meetings."

  content.push(
    { text: "" },
    {
      kind: "muted",
      text: dim(footerHint),
    },
  )
}

function appendChatMessage(content: RichLine[], message: ChatMessageLine) {
  const label = message.role === "user" ? "You" : "Granary"
  const color = message.role === "user" ? GranaryTheme.chatUser : GranaryTheme.chatAssistant
  const prefix = message.role === "user" ? fg(GranaryTheme.accent)("▸ ") : fg(GranaryTheme.chatAssistant)("◇ ")

  content.push({ kind: "body", text: t`${prefix}${bold(fg(color)(label))}  ${message.content}` })

  if (message.role !== "assistant" || !message.sources?.length) return

  content.push({ kind: "muted", text: dim("Sources:") })
  for (const source of message.sources) {
    content.push({ kind: "muted", text: dim(`  • ${source.meetingTitle}: ${source.snippet}`) })
  }
}

function appendHelp(content: RichLine[]) {
  content.push({ kind: "heading", text: t`${bold("Shortcuts")}` })
  for (const line of MEETING_SHORTCUTS) content.push({ kind: "muted", text: dim(line) })
  content.push({ text: "" })
  content.push({ kind: "heading", text: t`${bold("Social signal ethics")}` })
  for (const line of ETHICS_PANEL_LINES) content.push({ kind: "quote", text: fg(GranaryTheme.textMuted)(line) })
}

function finishDetail(input: DetailViewInput, content: RichLine[], tabIndex: number): RichTuiView {
  const footers: Record<MeetingScreen, string> = {
    overview: "1-6 tabs  t/n/s/c jump  click tabs  b back  q quit",
    transcript: "j/k scroll  1-6 tabs  b back  q quit",
    social: "j/k scroll  1-6 tabs  b back  q quit",
    notes: "j/k scroll  1-6 tabs  b back  q quit",
    chat: "a scope  /all query  Enter send  1-6 tabs  b back  q quit",
    help: "? help  1-6 tabs  b back  q quit",
  }
  return {
    kind: "meeting_detail",
    brandTitle: "GRANARY",
    subtitle: input.meeting.title,
    statusBadge: t`${fg(statusColor(input.meeting.status))(statusLabel(input.meeting.status))}`,
    tabs: SCREEN_TABS,
    activeTabIndex: tabIndex,
    content,
    footer: footers[input.screen],
    scrollOffset: input.scrollOffset ?? 0,
    thinking: input.thinking,
  }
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
  for (const signal of artifacts?.social?.signals ?? []) map.set(signal.id, signal)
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
