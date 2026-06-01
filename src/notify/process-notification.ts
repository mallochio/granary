import { type ChildProcess, spawn } from "node:child_process"

export type NotifyProcessingCompleteInput = {
  title: string
  meetingId: string
  granaryHome: string
  success: boolean
  errorMessage?: string
}

type SpawnFn = typeof spawn

type NotifyDeps = {
  platform: string
  spawn: SpawnFn
  log: (line: string) => void
}

function escapeForAppleScript(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')
}

function buildNotificationMessage(input: NotifyProcessingCompleteInput): string {
  if (input.success) {
    return "Processing complete"
  }
  if (input.errorMessage) {
    return `Processing failed: ${input.errorMessage}`
  }
  return "Processing failed"
}

export function notifyProcessingComplete(input: NotifyProcessingCompleteInput, deps?: Partial<NotifyDeps>): void {
  const platform = deps?.platform ?? process.platform
  const spawnFn = deps?.spawn ?? spawn
  const log = deps?.log ?? ((line: string) => console.log(line))
  const message = buildNotificationMessage(input)

  if (platform === "darwin") {
    try {
      const script = `display notification "${escapeForAppleScript(message)}" with title "Granary" subtitle "${escapeForAppleScript(input.title)}"`
      const child = spawnFn("osascript", ["-e", script], { detached: true, stdio: "ignore" }) as ChildProcess
      child.on("error", () => {})
      child.unref()
    } catch {
      // graceful no-op
    }
    return
  }

  const status = input.success ? "complete" : "failed"
  log(`[granary] ${input.meetingId} (${input.title}) processing ${status} — ${input.granaryHome}`)
}
