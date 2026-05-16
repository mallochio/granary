import { runMain } from "./main"
import { createExecutableRuntimeConfig } from "./executable-runtime"
import type { TuiModel } from "../tui/open-tui-app"
import { createOpenTuiRenderer } from "../tui/opentui-surface"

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
    
    // Inject real OpenTUI renderer only if writing to an interactive terminal
    const renderTui = input.stdout.isTTY ? createOpenTuiRenderer() : undefined

    const runtime = input.buildRuntime({ ...config, env: input.env, stdout: input.stdout, renderTui })
    return runMain({ argv, runtime })
  }
}
