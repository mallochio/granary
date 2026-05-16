export function parseCli(args: string[]) {
  if (args[0] === "process") return { command: "process", meetingId: args[1] }
  if (args[0] === "import") return { command: "import", mediaPath: args[1], title: args[2] }
  if (args[0] === "open") return { command: "open", meetingId: args[1] }
  if (args[0] === "doctor") return { command: "doctor" }
  return { command: "help" }
}
