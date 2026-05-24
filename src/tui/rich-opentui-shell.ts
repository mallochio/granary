import {
  ASCIIFontRenderable,
  BoxRenderable,
  InputRenderable,
  InputRenderableEvents,
  ScrollBoxRenderable,
  SelectRenderable,
  SelectRenderableEvents,
  TabSelectRenderable,
  TabSelectRenderableEvents,
  TextRenderable,
  dim,
  fg,
  isEditBufferRenderable,
  t,
} from "@opentui/core"
import type { Renderable } from "@opentui/core/Renderable.js"
import type { CliRenderer } from "@opentui/core/renderer.js"

import { GranaryTheme } from "./granary-tui-theme"
import type { MeetingScreen } from "./meeting-app-model"
import { MEETING_SCREEN_ORDER } from "./meeting-app-model"
import { clearRenderableChildren } from "./opentui-mount"
import type { RichTuiView } from "./rich-tui-view"

export type RichTuiShellCallbacks = {
  onScreenTab?: (screen: MeetingScreen) => void
  onMeetingIndexChange?: (index: number) => void
  onMeetingOpen?: (index: number) => void
  onChatSubmit?: (text: string) => void
}

export class RichTuiShell {
  private readonly shell: BoxRenderable
  private readonly subtitleText: TextRenderable
  private readonly statusText: TextRenderable
  private readonly tabs: TabSelectRenderable
  private readonly meetingSelect: SelectRenderable
  private readonly bodyScroll: ScrollBoxRenderable
  private readonly chatRow: BoxRenderable
  private readonly chatInput: InputRenderable
  private readonly footerText: TextRenderable
  private suppressEvents = false
  private listMode = true

  constructor(
    private readonly renderer: CliRenderer,
    parent: Renderable,
    private readonly callbacks: RichTuiShellCallbacks,
  ) {
    this.shell = new BoxRenderable(renderer, {
      flexDirection: "column",
      width: "100%",
      height: "100%",
      backgroundColor: GranaryTheme.bg,
      border: false,
    })
    parent.add(this.shell)

    const header = new BoxRenderable(renderer, {
      flexDirection: "row",
      width: "100%",
      height: 5,
      backgroundColor: GranaryTheme.bgElevated,
      border: ["bottom"],
      borderColor: GranaryTheme.border,
      padding: 1,
      columnGap: 2,
    })
    this.shell.add(header)
    header.add(
      new ASCIIFontRenderable(renderer, {
        text: "GRANARY",
        font: "tiny",
        color: GranaryTheme.accent,
      }),
    )
    const headerMeta = new BoxRenderable(renderer, {
      flexDirection: "column",
      flexGrow: 1,
      backgroundColor: GranaryTheme.bgElevated,
      border: false,
    })
    header.add(headerMeta)
    this.subtitleText = new TextRenderable(renderer, { content: "" })
    this.statusText = new TextRenderable(renderer, { content: "" })
    headerMeta.add(this.subtitleText)
    headerMeta.add(this.statusText)

    this.tabs = new TabSelectRenderable(renderer, {
      width: "100%",
      height: 3,
      options: [],
      backgroundColor: GranaryTheme.bgElevated,
      textColor: GranaryTheme.textMuted,
      focusedBackgroundColor: GranaryTheme.bgSelected,
      focusedTextColor: GranaryTheme.text,
      selectedBackgroundColor: GranaryTheme.bgSelected,
      selectedTextColor: GranaryTheme.accent,
      selectedDescriptionColor: GranaryTheme.textMuted,
      showDescription: false,
      showUnderline: true,
      visible: false,
    })
    this.tabs.on(TabSelectRenderableEvents.SELECTION_CHANGED, () => {
      if (this.suppressEvents || this.listMode) return
      const screen = MEETING_SCREEN_ORDER[this.tabs.getSelectedIndex()] ?? "overview"
      this.callbacks.onScreenTab?.(screen)
    })
    this.shell.add(this.tabs)

    const main = new BoxRenderable(renderer, {
      flexDirection: "column",
      flexGrow: 1,
      width: "100%",
      backgroundColor: GranaryTheme.bg,
      border: false,
    })
    this.shell.add(main)

    this.meetingSelect = new SelectRenderable(renderer, {
      flexGrow: 1,
      width: "100%",
      options: [],
      backgroundColor: GranaryTheme.bg,
      textColor: GranaryTheme.textMuted,
      focusedBackgroundColor: GranaryTheme.bgSelected,
      focusedTextColor: GranaryTheme.text,
      selectedBackgroundColor: GranaryTheme.bgSelected,
      selectedTextColor: GranaryTheme.accent,
      selectedDescriptionColor: GranaryTheme.textDim,
      descriptionColor: GranaryTheme.textDim,
      showDescription: true,
      visible: true,
    })
    this.meetingSelect.on(SelectRenderableEvents.SELECTION_CHANGED, () => {
      if (this.suppressEvents || !this.listMode) return
      this.callbacks.onMeetingIndexChange?.(this.meetingSelect.getSelectedIndex())
    })
    this.meetingSelect.on(SelectRenderableEvents.ITEM_SELECTED, () => {
      if (this.suppressEvents || !this.listMode) return
      this.callbacks.onMeetingOpen?.(this.meetingSelect.getSelectedIndex())
    })
    main.add(this.meetingSelect)

    this.bodyScroll = new ScrollBoxRenderable(renderer, {
      flexGrow: 1,
      width: "100%",
      backgroundColor: GranaryTheme.bg,
      border: false,
      scrollY: true,
      scrollX: false,
      visible: false,
      viewportOptions: { backgroundColor: GranaryTheme.bg, border: false },
      contentOptions: {
        flexDirection: "column",
        backgroundColor: GranaryTheme.bg,
        border: false,
        padding: 1,
      },
    })
    main.add(this.bodyScroll)

    this.chatRow = new BoxRenderable(renderer, {
      flexDirection: "column",
      width: "100%",
      height: 3,
      backgroundColor: GranaryTheme.bgElevated,
      border: ["top"],
      borderColor: GranaryTheme.border,
      padding: 1,
      visible: false,
    })
    main.add(this.chatRow)
    this.chatRow.add(
      new TextRenderable(renderer, {
        content: dim("Ask Granary"),
      }),
    )
    this.chatInput = new InputRenderable(renderer, {
      width: "100%",
      placeholder: "Ask about this meeting…",
      backgroundColor: GranaryTheme.bgSelected,
      textColor: GranaryTheme.text,
    })
    this.chatInput.on(InputRenderableEvents.ENTER, () => {
      const text = this.chatInput.value.trim()
      if (!text) return
      this.chatInput.value = ""
      this.callbacks.onChatSubmit?.(text)
    })
    this.chatRow.add(this.chatInput)

    const footer = new BoxRenderable(renderer, {
      width: "100%",
      height: 3,
      backgroundColor: GranaryTheme.bgElevated,
      border: ["top"],
      borderColor: GranaryTheme.border,
      padding: 1,
    })
    this.shell.add(footer)
    this.footerText = new TextRenderable(renderer, { content: "" })
    footer.add(this.footerText)
  }

  isChatInputFocused(): boolean {
    const focused = this.renderer.currentFocusedEditor
    return focused !== null && isEditBufferRenderable(focused) && focused === this.chatInput
  }

  focusChat(): void {
    this.chatInput.focus()
  }

  clearChatInput(): void {
    this.chatInput.value = ""
  }

  update(view: RichTuiView, options?: { focusChat?: boolean }): void {
    this.listMode = view.kind === "meetings_list"
    this.subtitleText.content = t`${fg(GranaryTheme.text)(view.subtitle)}`
    this.statusText.content = this.formatStatusBadge(view.statusBadge)
    this.footerText.content = dim(view.footer)

    this.updateVisibility(view)

    this.suppressEvents = true
    if (this.listMode) {
      this.updateMeetingSelect(view)
    } else {
      this.updateTabs(view)
      this.updateDetailScroll(view, options)
    }
    this.suppressEvents = false
  }

  private formatStatusBadge(statusBadge: RichTuiView["statusBadge"]): RichTuiView["statusBadge"] | "" {
    return statusBadge ?? ""
  }

  private updateVisibility(view: RichTuiView): void {
    this.tabs.visible = !this.listMode && view.tabs.length > 1
    this.meetingSelect.visible = this.listMode
    this.bodyScroll.visible = !this.listMode
    this.chatRow.visible = !this.listMode && view.tabs[view.activeTabIndex]?.id === "chat"
  }

  private updateTabs(view: RichTuiView): void {
    if (view.tabs.length <= 1) return

    this.tabs.options = view.tabs.map((tab) => ({
      name: tab.label,
      description: tab.description,
      value: tab.id,
    }))
    this.tabs.setSelectedIndex(view.activeTabIndex)
  }

  private updateMeetingSelect(view: RichTuiView): void {
    const items = view.libraryItems ?? []
    if (items.length === 0) {
      this.meetingSelect.options = []
      this.meetingSelect.visible = false
      this.bodyScroll.visible = true
      this.setScrollContent(view)
      return
    }

    this.meetingSelect.options = items
    this.meetingSelect.setSelectedIndex(view.librarySelectedIndex ?? 0)
    this.meetingSelect.visible = true
    this.bodyScroll.visible = false
    this.meetingSelect.focus()
  }

  private updateDetailScroll(view: RichTuiView, options?: { focusChat?: boolean }): void {
    this.setScrollContent(view)
    this.bodyScroll.scrollTop = view.scrollOffset

    if (options?.focusChat && this.chatRow.visible) this.focusChat()
    else this.tabs.focus()
  }

  private setScrollContent(view: RichTuiView): void {
    clearRenderableChildren(this.bodyScroll.content)
    for (const line of view.content) {
      const content = typeof line.text === "object" && line.text !== null && "chunks" in line.text
        ? line.text
        : String(line.text)
      const fgColor = resolveLineColor(line.kind)
      this.bodyScroll.content.add(
        new TextRenderable(this.renderer, {
          content,
          fg: fgColor,
        }),
      )
    }
    if (view.thinking) {
      this.bodyScroll.content.add(
        new TextRenderable(this.renderer, {
          content: t`${fg(GranaryTheme.accent)("◌")} ${dim("Thinking…")}`,
        }),
      )
    }
  }

  destroy(): void {
    this.shell.destroyRecursively()
  }
}

function resolveLineColor(kind: string): string {
  if (kind === "muted") return GranaryTheme.textMuted
  if (kind === "heading") return GranaryTheme.accent
  if (kind === "quote") return GranaryTheme.text
  return GranaryTheme.text
}

