export type ProcessFromStage = "scratch" | "transcript" | "social" | "notes"

export type ParsedProcessArgs = {
  meetingId: string
  demo: boolean
  dryRun: boolean
  from: ProcessFromStage
}

export function parseProcessArgs(args: string[]): ParsedProcessArgs | null {
  if (args[0] !== "process" || !args[1]) return null

  let demo = false
  let dryRun = false
  let from: ProcessFromStage = "scratch"
  for (let index = 2; index < args.length; index++) {
    if (args[index] === "--demo") demo = true
    if (args[index] === "--dry-run") dryRun = true
    if (args[index] === "--from" && args[index + 1]) {
      from = args[index + 1] as ProcessFromStage
      index++
    }
  }

  return { meetingId: args[1], demo, dryRun, from }
}
