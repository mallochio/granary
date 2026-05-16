import type { TuiModel } from "./open-tui-app"

export type OpenTuiSurface = {
  setTitle(title: string): void
  addPane(title: string, lines: string[]): void
}

export function renderTuiModel(model: TuiModel, surface: OpenTuiSurface): void {
  surface.setTitle(model.title)
  for (const pane of model.panes) surface.addPane(pane.title, pane.lines)
}
