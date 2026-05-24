import { join } from "node:path"

export type EventDecision = "pending" | "skipped" | "recording" | "done"

export type DaemonState = {
  events: Record<string, { status: EventDecision; snoozeUntil?: string }>
  recordingEventId?: string
  lastPollAt?: string
  lastCalendarError?: string
}

export function daemonStatePath(granaryHome: string): string {
  return join(granaryHome, "daemon-state.json")
}

export async function readDaemonState(granaryHome: string): Promise<DaemonState> {
  try {
    return await Bun.file(daemonStatePath(granaryHome)).json() as DaemonState
  } catch {
    return { events: {} }
  }
}

export async function writeDaemonState(granaryHome: string, state: DaemonState): Promise<void> {
  await Bun.write(daemonStatePath(granaryHome), JSON.stringify(state, null, 2))
}

export function daemonSocketPath(granaryHome: string): string {
  return join(granaryHome, "granary.sock")
}

export function daemonPidPath(granaryHome: string): string {
  return join(granaryHome, "daemon.pid")
}
