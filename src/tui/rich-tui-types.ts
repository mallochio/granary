import type { StyledText } from "@opentui/core"

import type { MeetingScreen } from "./meeting-app-model"
import type { RichLine } from "./rich-line"

export type { RichLine } from "./rich-line"

export type RichTab = { id: MeetingScreen | "meetings"; label: string; description: string }

export type RichLibraryItem = { name: string; description: string; value: number }

export type RichTuiView = {
  kind: "meetings_list" | "meeting_detail"
  brandTitle: string
  subtitle: string
  statusBadge?: StyledText | string
  tabs: RichTab[]
  activeTabIndex: number
  content: RichLine[]
  footer: string
  scrollOffset: number
  thinking?: boolean
  libraryItems?: RichLibraryItem[]
  librarySelectedIndex?: number
}
