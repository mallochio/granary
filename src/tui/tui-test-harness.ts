import type { CliRenderer } from "@opentui/core/renderer.js"
import { createTestRenderer } from "@opentui/core/testing"

const ESC = "\u001b"

export type TuiTestEnv = {
  renderer: CliRenderer
  captureFrame: () => string
  renderOnce: () => Promise<void>
  destroy: () => void
}

/** Strip ANSI escape sequences for stable assertions on captured frames. */
export function stripAnsi(text: string): string {
  const csi = new RegExp(`${ESC}\\[[0-9;]*[a-zA-Z]`, "g")
  const osc = new RegExp(`${ESC}\\][^${String.fromCharCode(7)}]*(?:${String.fromCharCode(7)}|${ESC}\\\\)`, "g")
  return text.replace(csi, "").replace(osc, "")
}

export async function createTuiTestEnv(input?: {
  width?: number
  height?: number
}): Promise<TuiTestEnv> {
  const { renderer, captureCharFrame, renderOnce } = await createTestRenderer({
    width: input?.width ?? 100,
    height: input?.height ?? 32,
    testing: true,
  })

  return {
    renderer,
    captureFrame: () => stripAnsi(captureCharFrame()),
    renderOnce,
    destroy() {
      renderer.destroy()
    },
  }
}
