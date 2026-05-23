export function buildCliRuntime(input: {
  granaryHome: string
  runCli(args: string[], options: { granaryHome: string }): Promise<{ exitCode: number }>
  doctor?: () => Promise<{ exitCode: number }>
  runTui?: (args: string[]) => Promise<{ exitCode: number }>
  browse?: (args: string[]) => Promise<{ exitCode: number }>
  status?: () => Promise<{ exitCode: number }>
  daemon?: (args: string[]) => Promise<{ exitCode: number }>
  skip?: (args: string[]) => Promise<{ exitCode: number }>
  snooze?: (args: string[]) => Promise<{ exitCode: number }>
  stop?: () => Promise<{ exitCode: number }>
  open?: (args: string[]) => Promise<{ exitCode: number }>
  importMedia?: (args: string[]) => Promise<{ exitCode: number }>
  memory?: (args: string[]) => Promise<{ exitCode: number }>
  chat?: (args: string[]) => Promise<{ exitCode: number }>
  logs?: (args: string[]) => Promise<{ exitCode: number }>
  exportMeeting?: (args: string[]) => Promise<{ exitCode: number }>
  renameSpeaker?: (args: string[]) => Promise<{ exitCode: number }>
  deleteMeeting?: (args: string[]) => Promise<{ exitCode: number }>
  listMeetings?: () => Promise<{ exitCode: number }>
  version?: () => Promise<{ exitCode: number }>
  meet?: (args: string[]) => Promise<{ exitCode: number }>
  record?: (args: string[]) => Promise<{ exitCode: number }>
  config?: (args: string[]) => Promise<{ exitCode: number }>
  importIcs?: (args: string[]) => Promise<{ exitCode: number }>
  openMedia?: (args: string[]) => Promise<{ exitCode: number }>
}) {
  return {
    async run(args: string[]): Promise<{ exitCode: number }> {
      if (args.length === 0 && input.status) return input.status()
      if (args[0] === "version" && input.version) return input.version()
      if (args[0] === "daemon" && input.daemon) return input.daemon(args)
      if (args[0] === "status" && input.status) return input.status()
      if (args[0] === "skip" && input.skip) return input.skip(args)
      if (args[0] === "snooze" && input.snooze) return input.snooze(args)
      if (args[0] === "stop" && input.stop) return input.stop()
      if (args[0] === "browse" && input.browse) return input.browse(args)
      if (args[0] === "process") return input.runCli(args, { granaryHome: input.granaryHome })
      if (args[0] === "doctor" && input.doctor) return input.doctor()
      if (args[0] === "meet" && input.meet) return input.meet(args)
      if (args[0] === "record" && input.record) return input.record(args)
      if (args[0] === "config" && input.config) return input.config(args)
      if (args[0] === "import-ics" && input.importIcs) return input.importIcs(args)
      if (args[0] === "open-media" && input.openMedia) return input.openMedia(args)
      if (args[0] === "open") {
        const browse = input.browse ?? input.runTui
        if (browse && !args.includes("--print")) return browse(args)
        if (input.open) return input.open(args)
      }
      if (args[0] === "import" && input.importMedia) return input.importMedia(args)
      if (args[0] === "memory" && input.memory) return input.memory(args)
      if (args[0] === "chat" && input.chat) return input.chat(args)
      if (args[0] === "logs" && input.logs) return input.logs(args)
      if (args[0] === "export" && input.exportMeeting) return input.exportMeeting(args)
      if ((args[0] === "rename-speaker" || (args[0] === "speaker" && args[1] === "rename")) && input.renameSpeaker) {
        if (args[0] === "speaker") return input.renameSpeaker(["rename-speaker", args[2], args[3], ...args.slice(4)])
        return input.renameSpeaker(args)
      }
      if (args[0] === "delete" && input.deleteMeeting) return input.deleteMeeting(args)
      if (args[0] === "list" && input.listMeetings) return input.listMeetings()
      return { exitCode: 1 }
    },
  }
}
