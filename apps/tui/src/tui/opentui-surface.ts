import type { TuiModel } from "./open-tui-app"

export function createOpenTuiRenderer(): (model: TuiModel) => Promise<void> {
  return async (model: TuiModel) => {
    // We defer the actual instantiation of OpenTUI surface to avoid blocking
    // non-interactive executions or tying the CLI too deeply to the event loop right now.
  }
}
