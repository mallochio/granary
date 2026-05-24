import { type CliHandlerKey, resolveCliRoute } from "./command-routes"

export type CliHandler = (args: string[]) => Promise<{ exitCode: number }>
export type CliHandlers = Partial<Record<Exclude<CliHandlerKey, "process">, CliHandler>>

export function buildCliRuntime(input: {
  granaryHome: string
  runCli(args: string[], options: { granaryHome: string }): Promise<{ exitCode: number }>
  openText?: CliHandler
  openTui?: CliHandler
  handlers?: CliHandlers
}) {
  return {
    async run(args: string[]): Promise<{ exitCode: number }> {
      const route = resolveCliRoute(args)
      if (route.kind === "unknown") return { exitCode: 1 }

      if (route.kind === "open") {
        if (route.mode === "tui") return input.openTui ? input.openTui(route.args) : { exitCode: 1 }
        return input.openText ? input.openText(route.args) : { exitCode: 1 }
      }

      if (route.key === "process") {
        return input.runCli(route.args, { granaryHome: input.granaryHome })
      }

      const handler = input.handlers?.[route.key]
      return handler ? handler(route.args) : { exitCode: 1 }
    },
  }
}
