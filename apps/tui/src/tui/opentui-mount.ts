import { BoxRenderable, TextRenderable } from "@opentui/core"
import type { CliRenderer } from "@opentui/core/renderer.js"
import type { Renderable } from "@opentui/core/Renderable.js"
import type { TuiModel } from "./open-tui-app"

export function clearRenderableChildren(parent: Renderable): void {
  for (const child of [...parent.getChildren()]) {
    child.destroy()
  }
}

export function mountTuiModel(renderer: CliRenderer, parent: Renderable, model: TuiModel): BoxRenderable {
  const rootBox = new BoxRenderable(renderer, {
    flexDirection: "column",
    width: "100%",
    height: "100%",
    title: model.title,
    border: true,
    padding: 1,
    rowGap: 1,
  })
  parent.add(rootBox)

  for (const pane of model.panes) {
    const paneBox = new BoxRenderable(renderer, {
      flexDirection: "column",
      width: "100%",
      title: pane.title,
      border: true,
      padding: 1,
    })

    for (const line of pane.lines) {
      paneBox.add(new TextRenderable(renderer, { content: line }))
    }

    rootBox.add(paneBox)
  }

  return rootBox
}
