export function buildCliRuntime(input: {
  granaryHome: string
  runCli(args: string[], options: { granaryHome: string }): Promise<{ exitCode: number }>
}) {
  return {
    async run(args: string[]): Promise<{ exitCode: number }> {
      if (args[0] === "process") return input.runCli(args, { granaryHome: input.granaryHome })
      return { exitCode: 1 }
    },
  }
}
