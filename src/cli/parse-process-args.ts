export const PROCESS_FROM_STAGES = ["scratch", "transcript", "notes"] as const

export type ProcessFromStage = (typeof PROCESS_FROM_STAGES)[number]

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
      from = parseProcessFromStage(args[index + 1])
      index++
    }
  }

  return { meetingId: args[1], demo, dryRun, from }
}

function parseProcessFromStage(value: string): ProcessFromStage {
  const stage = PROCESS_FROM_STAGES.find((candidate) => candidate === value)
  if (!stage) {
    throw new Error(`Unknown --from stage "${value}". Valid values: ${PROCESS_FROM_STAGES.join(", ")}.`)
  }
  return stage
}
