import { bold, dim, fg, t } from "@opentui/core"

import type { MeetingArtifacts, MeetingIndex } from "../storage/file-meeting-store"
import { GranaryTheme, statusColor, statusLabel } from "./granary-tui-theme"
import type { InteractiveSessionState } from "./interactive-session"
import { ledgerRule } from "./ledger-decoration"
import type { ChatMessageLine, MeetingScreen } from "./meeting-app-model"
import { MEETING_SCREEN_ORDER } from "./meeting-app-model"
import { buildRichMeetingDetailView } from "./rich-meeting-detail"
import type { RichLine, RichTuiView } from "./rich-tui-types"

export type { RichLine, RichTab, RichLibraryItem, RichTuiView } from "./rich-tui-types"
export { buildRichMeetingDetailView } from "./rich-meeting-detail"

export function buildRichMeetingsListView(input: {
  meetings: Array<{ id: string; title: string; status: string }>
  selectedIndex: number
}): RichTuiView {
  const content: RichLine[] = [
    { kind: "heading", text: t`${bold(fg(GranaryTheme.accent)("Meetings"))}` },
    { kind: "muted", text: dim("Select a meeting and press Enter to open.") },
    { kind: "muted", text: ledgerRule() },
    { text: "" },
  ]

  if (input.meetings.length === 0) {
    content.push({
      kind: "body",
      text: t`${fg(GranaryTheme.textMuted)("No meetings yet. Run: granary import <media-path>")}`,
    })
  } else {
    content.push({
      kind: "muted",
      text: dim(`${input.meetings.length} meeting${input.meetings.length === 1 ? "" : "s"} in archive`),
    })
    content.push({ text: "" })
    for (const [index, meeting] of input.meetings.entries()) {
      const selected = index === input.selectedIndex
      const marker = selected ? fg(GranaryTheme.accent)("▸ ") : dim("  ")
      const title = selected ? bold(fg(GranaryTheme.text)(meeting.title)) : fg(GranaryTheme.textMuted)(meeting.title)
      content.push({
        kind: selected ? "heading" : "body",
        text: t`${marker}${title}  ${fg(statusColor(meeting.status))(statusLabel(meeting.status))}`,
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

export function buildRichTuiViewFromSession(input: {
  state: InteractiveSessionState
  meetings: Array<{ id: string; title: string; status: string }>
  meeting?: MeetingIndex
  artifacts?: MeetingArtifacts
  chatHistory: ChatMessageLine[]
  thinking?: boolean
}): RichTuiView {
  if (input.state.mode === "meetings_list") {
    return buildRichMeetingsListView({ meetings: input.meetings, selectedIndex: input.state.selectedMeetingIndex })
  }
  if (!input.meeting) {
    return buildRichMeetingsListView({ meetings: input.meetings, selectedIndex: 0 })
  }
  return buildRichMeetingDetailView({
    meeting: input.meeting,
    artifacts: input.artifacts,
    screen: input.state.screen,
    scrollOffset: input.state.scrollOffset,
    chatHistory: input.chatHistory,
    chatScope: input.state.chatScope,
    thinking: input.thinking,
  })
}
