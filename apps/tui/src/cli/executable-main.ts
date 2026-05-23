import { runMain } from "./main"
import { createExecutableRuntimeConfig } from "./executable-runtime"
import type { TuiModel } from "../tui/open-tui-app"

export function createExecutableMain(input: {
  env: Record<string, string | undefined>
  stdout: NodeJS.WriteStream | { write(text: string): void; isTTY?: boolean }
  buildRuntime(config: {
    granaryHome: string
    env: Record<string, string | undefined>
    stdout: { write(text: string): void }
    renderTui?: (model: TuiModel) => Promise<void> | void
  }): {
    run(args: string[]): Promise<{ exitCode: number }>
  }
}) {
  return async (argv: string[]): Promise<number> => {
    const config = createExecutableRuntimeConfig({ env: input.env })

    let renderTui: ((model: TuiModel) => Promise<void> | void) | undefined
    const command = argv[2]
    if (input.stdout.isTTY && command === "open") {
      try {
        const { createOpenTuiRenderer } = await import("../tui/opentui-surface")
        renderTui = createOpenTuiRenderer()
      } catch {
        renderTui = undefined
      }
    }

    const runtime = input.buildRuntime({ ...config, env: input.env, stdout: input.stdout, renderTui })
    return runMain({ argv, runtime })
  }
}
