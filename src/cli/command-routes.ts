export type CliHandlerKey =
  | "status"
  | "version"
  | "daemon"
  | "skip"
  | "snooze"
  | "stop"
  | "process"
  | "doctor"
  | "meet"
  | "record"
  | "config"
  | "importIcs"
  | "openMedia"
  | "importMedia"
  | "memory"
  | "logs"
  | "exportMeeting"
  | "renameSpeaker"
  | "deleteMeeting"
  | "listMeetings"

export type CliRoute =
  | { kind: "handler"; key: CliHandlerKey; args: string[] }
  | { kind: "unknown" }

const COMMAND_TO_HANDLER: Record<string, CliHandlerKey> = {
  version: "version",
  daemon: "daemon",
  status: "status",
  skip: "skip",
  snooze: "snooze",
  stop: "stop",
  process: "process",
  doctor: "doctor",
  meet: "meet",
  record: "record",
  config: "config",
  "import-ics": "importIcs",
  "open-media": "openMedia",
  import: "importMedia",
  memory: "memory",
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

  const key = COMMAND_TO_HANDLER[args[0]]
  if (key) return { kind: "handler", key, args }
  return { kind: "unknown" }
}
