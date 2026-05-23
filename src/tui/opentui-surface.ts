import { createCliRenderer } from "@opentui/core"
import type { TuiModel } from "./open-tui-app"
import { mountTuiModel } from "./opentui-mount"

export function createOpenTuiRenderer(options?: {
  exitAfterRender?: boolean
  testing?: boolean
}): (model: TuiModel) => Promise<void> {
  return async (model: TuiModel) => {
    let resolveClose: () => void
    const closePromise = new Promise<void>((resolve) => {
      resolveClose = resolve
    })

    const renderer = await createCliRenderer({
      exitOnCtrlC: true,
      enableMouseMovement: false,
      testing: options?.testing,
      onDestroy() {
        resolveClose?.()
      },
    })

    mountTuiModel(renderer, renderer.root, model)

    if (options?.exitAfterRender) {
      renderer.destroy()
    } else {
      await closePromise
    }
  }
}
