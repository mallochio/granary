import {
  ASCIIFontRenderable,
  BoxRenderable,
  ScrollBoxRenderable,
  TabSelectRenderable,
  TextRenderable,
} from "@opentui/core"
import { dim, fg, t } from "@opentui/core"
import type { Renderable } from "@opentui/core/Renderable.js"
import type { CliRenderer } from "@opentui/core/renderer.js"

import { GranaryTheme } from "./granary-tui-theme"
import type { RichTuiView } from "./rich-tui-view"

export function mountRichTuiView(renderer: CliRenderer, parent: Renderable, view: RichTuiView): void {
  const shell = new BoxRenderable(renderer, {
    flexDirection: "column",
    width: "100%",
    height: "100%",
    backgroundColor: GranaryTheme.bg,
    border: false,
    padding: 0,
    gap: 0,
  })
  parent.add(shell)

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
  shell.add(header)

  header.add(
    new ASCIIFontRenderable(renderer, {
      text: view.brandTitle,
      font: "tiny",
      color: GranaryTheme.accent,
    }),
  )

  const headerMeta = new BoxRenderable(renderer, {
    flexDirection: "column",
    flexGrow: 1,
    backgroundColor: GranaryTheme.bgElevated,
    border: false,
    padding: 0,
  })
  header.add(headerMeta)
  headerMeta.add(
    new TextRenderable(renderer, {
      content: t`${fg(GranaryTheme.text)(view.subtitle)}`,
    }),
  )
  if (view.statusBadge) {
    headerMeta.add(
      new TextRenderable(renderer, {
        content: typeof view.statusBadge === "string" ? view.statusBadge : view.statusBadge,
      }),
    )
  }

  if (view.tabs.length > 1) {
    const tabs = new TabSelectRenderable(renderer, {
      width: "100%",
      height: 3,
      options: view.tabs.map((tab) => ({
        name: tab.label,
        description: tab.description,
        value: tab.id,
      })),
      backgroundColor: GranaryTheme.bgElevated,
      textColor: GranaryTheme.textMuted,
      focusedBackgroundColor: GranaryTheme.bgSelected,
      focusedTextColor: GranaryTheme.text,
      selectedBackgroundColor: GranaryTheme.bgSelected,
      selectedTextColor: GranaryTheme.accent,
      selectedDescriptionColor: GranaryTheme.textMuted,
      showDescription: false,
      showUnderline: true,
    })
    tabs.setSelectedIndex(view.activeTabIndex)
    shell.add(tabs)
  }

  const bodyScroll = new ScrollBoxRenderable(renderer, {
    flexGrow: 1,
    width: "100%",
    backgroundColor: GranaryTheme.bg,
    border: false,
    scrollY: true,
    scrollX: false,
    viewportOptions: { backgroundColor: GranaryTheme.bg, border: false },
    contentOptions: {
      flexDirection: "column",
      backgroundColor: GranaryTheme.bg,
      border: false,
      padding: 1,
      rowGap: 0,
    },
  })
  shell.add(bodyScroll)

  for (const line of view.content) {
    const content = line.text instanceof Object && "chunks" in line.text ? line.text : String(line.text)
    bodyScroll.content.add(
      new TextRenderable(renderer, {
        content,
        fg: line.kind === "muted" ? GranaryTheme.textMuted : GranaryTheme.text,
      }),
    )
  }

  if (view.thinking) {
    bodyScroll.content.add(
      new TextRenderable(renderer, {
        content: t`${fg(GranaryTheme.accent)("◌")} ${dim("Thinking…")}`,
      }),
    )
  }

  bodyScroll.scrollTop = view.scrollOffset

  const footer = new BoxRenderable(renderer, {
    width: "100%",
    height: 3,
    backgroundColor: GranaryTheme.bgElevated,
    border: ["top"],
    borderColor: GranaryTheme.border,
    padding: 1,
  })
  shell.add(footer)
  footer.add(
    new TextRenderable(renderer, {
      content: dim(view.footer),
    }),
  )
}
