export type CliHandlerKey =
  | "status"
  | "version"
  | "daemon"
  | "skip"
  | "snooze"
  | "stop"
  | "browse"
  | "process"
  | "doctor"
  | "meet"
  | "record"
  | "config"
  | "importIcs"
  | "openMedia"
  | "importMedia"
  | "memory"
  | "chat"
  | "logs"
  | "exportMeeting"
  | "renameSpeaker"
  | "deleteMeeting"
  | "listMeetings"

export type CliRoute =
  | { kind: "handler"; key: CliHandlerKey; args: string[] }
  | { kind: "open"; mode: "tui" | "text"; args: string[] }
  | { kind: "unknown" }

const COMMAND_TO_HANDLER: Record<string, CliHandlerKey> = {
  version: "version",
  daemon: "daemon",
  status: "status",
  skip: "skip",
  snooze: "snooze",
  stop: "stop",
  browse: "browse",
  process: "process",
  doctor: "doctor",
  meet: "meet",
  record: "record",
  config: "config",
  "import-ics": "importIcs",
  "open-media": "openMedia",
  import: "importMedia",
  memory: "memory",
  chat: "chat",
  logs: "logs",
  export: "exportMeeting",
  "rename-speaker": "renameSpeaker",
  delete: "deleteMeeting",
  list: "listMeetings",
}

export function normalizeCliArgs(args: string[]): string[] {
  if (args[0] === "speaker" && args[1] === "rename") {
    return ["rename-speaker", args[2], args[3], ...args.slice(4)]
  }
  return args
}

export function resolveCliRoute(rawArgs: string[]): CliRoute {
  const args = normalizeCliArgs(rawArgs)
  if (args.length === 0) return { kind: "handler", key: "status", args }

  const command = args[0]
  if (command === "open") {
    return { kind: "open", mode: args.includes("--print") ? "text" : "tui", args }
  }

  const key = COMMAND_TO_HANDLER[command]
  if (key) return { kind: "handler", key, args }
  return { kind: "unknown" }
}
