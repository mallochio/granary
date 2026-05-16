import { createCliRenderer, BoxRenderable, TextRenderable } from "@opentui/core"
import type { TuiModel } from "./open-tui-app"

export function createOpenTuiRenderer(options?: {
  exitAfterRender?: boolean
  testing?: boolean
}): (model: TuiModel) => Promise<void> {
  return async (model: TuiModel) => {
    let resolveClose: () => void
    const closePromise = new Promise<void>((resolve) => { resolveClose = resolve })

    const renderer = await createCliRenderer({
      exitOnCtrlC: true,
      enableMouseMovement: false,
      testing: options?.testing,
      onDestroy() {
        resolveClose()
      }
    })

    const rootBox = new BoxRenderable(renderer, {
      flexDirection: "column",
      width: "100%",
      height: "100%",
      title: model.title,
      border: true,
      padding: 1,
      rowGap: 1,
    })
    renderer.root.add(rootBox)

    for (const pane of model.panes) {
      const paneBox = new BoxRenderable(renderer, {
        flexDirection: "column",
        width: "100%",
        title: pane.title,
        border: true,
        padding: 1,
      })

      for (const line of pane.lines) {
        const text = new TextRenderable(renderer, { content: line })
        paneBox.add(text)
      }

      rootBox.add(paneBox)
    }

    if (options?.exitAfterRender) {
      renderer.destroy()
    } else {
      await closePromise
    }
  }
}
