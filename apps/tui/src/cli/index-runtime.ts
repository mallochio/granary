export function buildCliRuntime(input: {
  granaryHome: string
  runCli(args: string[], options: { granaryHome: string }): Promise<{ exitCode: number }>
  doctor?: () => Promise<{ exitCode: number }>
  open?: (args: string[]) => Promise<{ exitCode: number }>
  importMedia?: (args: string[]) => Promise<{ exitCode: number }>
  record?: (args: string[]) => Promise<{ exitCode: number }>
  memory?: (args: string[]) => Promise<{ exitCode: number }>
  chat?: (args: string[]) => Promise<{ exitCode: number }>
  renameSpeaker?: (args: string[]) => Promise<{ exitCode: number }>
  deleteMeeting?: (args: string[]) => Promise<{ exitCode: number }>
}) {
  return {
    async run(args: string[]): Promise<{ exitCode: number }> {
      if (args[0] === "process") return input.runCli(args, { granaryHome: input.granaryHome })
      if (args[0] === "doctor" && input.doctor) return input.doctor()
      if (args[0] === "open" && input.open) return input.open(args)
      if (args[0] === "import" && input.importMedia) return input.importMedia(args)
      if (args[0] === "record" && input.record) return input.record(args)
      if (args[0] === "memory" && input.memory) return input.memory(args)
      if (args[0] === "chat" && input.chat) return input.chat(args)
      if (args[0] === "rename-speaker" && input.renameSpeaker) return input.renameSpeaker(args)
      if (args[0] === "delete" && input.deleteMeeting) return input.deleteMeeting(args)
      return { exitCode: 1 }
    },
  }
}
