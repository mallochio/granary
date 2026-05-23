import { runMain } from "./main"
import { createExecutableRuntimeConfig } from "./executable-runtime"

export function createExecutableMain(input: {
  env: Record<string, string | undefined>
  stdout: NodeJS.WriteStream | { write(text: string): void; isTTY?: boolean }
  buildRuntime: (config: {
    granaryHome: string
    env: Record<string, string | undefined>
    stdout: { write(text: string): void; isTTY?: boolean }
  }) => {
    run(args: string[]): Promise<{ exitCode: number }>
  }
}) {
  return async (argv: string[]): Promise<number> => {
    const config = createExecutableRuntimeConfig({ env: input.env })
    const runtime = input.buildRuntime({ ...config, env: input.env, stdout: input.stdout })
    return runMain({ argv, runtime })
  }
}
