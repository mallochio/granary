import { spawnSync } from "node:child_process"
import { homedir } from "node:os"
import { join } from "node:path"

import { loadGranaryConfig } from "../config/granary-config"
import { readActiveCapture } from "../daemon/active-capture-file"
import { daemonPidPath, readDaemonState } from "../daemon/daemon-state"
import type { IpcRequest, IpcResponse } from "../daemon/ipc-protocol"
import { runGranaryDaemon } from "../daemon/run-daemon"
import { daemonRequest, fetchAgenda, isDaemonConnectionError } from "./daemon-client"

async function withDaemonRequest(input: {
  granaryHome: string
  stdout: { write(text: string): void }
  request: IpcRequest
  onOk: (response: Extract<IpcResponse, { ok: true }>) => { exitCode: number; message?: string }
  onConnectionError?: string
}): Promise<{ exitCode: number }> {
  try {
    const response = await daemonRequest(input.granaryHome, input.request)
    if (!response.ok) {
      input.stdout.write(`${response.error}\n`)
      return { exitCode: 1 }
    }
    const result = input.onOk(response)
    if (result.message) input.stdout.write(`${result.message}\n`)
    return { exitCode: result.exitCode }
  } catch (err) {
    if (isDaemonConnectionError(err)) {
      const hint =
        process.platform === "darwin"
          ? "Granary daemon is not running. Start with: granary daemon run  (or: granary daemon install)"
          : "Granary daemon is not running. Start with: granary daemon run"
      input.stdout.write(`${input.onConnectionError ?? hint}\n`)
      return { exitCode: 1 }
    }
    throw err
  }
}

export async function runDaemonCommand(input: {
  granaryHome: string
  env: Record<string, string | undefined>
  args: string[]
  stdout: { write(text: string): void }
}): Promise<{ exitCode: number }> {
  const sub = input.args[1]
  if (sub === "run") return { exitCode: await runGranaryDaemon(input) }
  if (sub === "install") return installDaemon(input)
  if (sub === "uninstall") return uninstallDaemon(input)
  if (sub === "stop") {
    const response = await daemonRequest(input.granaryHome, { op: "shutdown" }).catch(() => undefined)
    if (!response?.ok) {
      input.stdout.write("Granary daemon is not running.\n")
      return { exitCode: 1 }
    }
    input.stdout.write("Granary daemon stopped.\n")
    return { exitCode: 0 }
  }
  input.stdout.write("Usage: granary daemon run | install | uninstall | stop\n")
  return { exitCode: 1 }
}

async function installDaemon(input: { granaryHome: string; stdout: { write(text: string): void } }) {
  if (process.platform !== "darwin") {
    input.stdout.write("launchd install is macOS-only. Run: granary daemon run\n")
    return { exitCode: 1 }
  }
  const home = homedir()
  const label = "ai.granary.daemon"
  const plistPath = join(home, "Library", "LaunchAgents", `${label}.plist`)
  const isBun = process.execPath.includes("bun")
  const granaryBin = isBun
    ? (process.env.GRANARY_BINARY || join(process.cwd(), "src", "cli", "index.ts"))
    : (process.argv[1] ?? "granary")
  const programArgs = isBun
    ? [process.execPath, granaryBin, "daemon", "run"]
    : [granaryBin, "daemon", "run"]

  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key><array>${programArgs.map((arg) => `<string>${arg}</string>`).join("")}</array>
  <key>EnvironmentVariables</key><dict><key>GRANARY_HOME</key><string>${input.granaryHome}</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
</dict></plist>`
  await Bun.write(plistPath, plist)
  spawnSync("launchctl", ["load", "-w", plistPath])
  input.stdout.write(`Installed daemon plist at ${plistPath}\n`)
  return { exitCode: 0 }
}

function uninstallDaemon(input: { granaryHome: string; stdout: { write(text: string): void } }) {
  const label = "ai.granary.daemon"
  const plistPath = join(homedir(), "Library", "LaunchAgents", `${label}.plist`)
  spawnSync("launchctl", ["unload", "-w", plistPath])
  input.stdout.write(`Unloaded ${label}\n`)
  return { exitCode: 0 }
}

export async function runStatusCommand(input: {
  granaryHome: string
  stdout: { write(text: string): void }
}): Promise<{ exitCode: number }> {
  const pid = await Bun.file(daemonPidPath(input.granaryHome)).text().catch(() => "")
  const capture = await readActiveCapture(input.granaryHome)
  const daemonState = await readDaemonState(input.granaryHome)
  const config = await loadGranaryConfig(input.granaryHome)
  const daemonRunning = Boolean(pid.trim())
  const daemonStatus = daemonRunning ? `running (pid ${pid.trim()})` : "stopped"
  input.stdout.write(`daemon: ${daemonStatus}\n`)
  if (capture) {
    input.stdout.write(`recording: ${capture.title} (${capture.meetingId})\n`)
  } else {
    input.stdout.write("recording: idle\n")
  }

  const autoRecord = config.daemon?.autoRecord ?? "prompt"
  input.stdout.write(`auto-record: ${autoRecord}\n`)

  if (!config.daemon?.calendarIcsUrl?.trim()) {
    input.stdout.write("calendar: not configured (granary config set daemon.calendarIcsUrl <ics-url>)\n")
  }

  if (config.daemon?.calendarIcsUrl?.trim() && daemonState.lastCalendarError) {
    input.stdout.write(`calendar-error: ${daemonState.lastCalendarError}\n`)
  }

  if (!daemonRunning && process.platform === "darwin") {
    input.stdout.write("hint: granary daemon install  # background agent (macOS)\n")
  } else if (!daemonRunning) {
    input.stdout.write("hint: granary daemon run\n")
  }

  const agenda = await fetchAgenda(input.granaryHome)
  if (agenda?.events.length) {
    input.stdout.write("upcoming:\n")
    for (const event of agenda.events.slice(0, 5)) {
      const mins = Math.round(event.startsInMs / 60_000)
      const timing = mins >= 0 ? `in ${mins}m` : "started"
      input.stdout.write(`  ${event.title} — ${timing} [${event.status}]\n`)
    }
  } else if (daemonRunning && config.daemon?.calendarIcsUrl?.trim()) {
    input.stdout.write("upcoming: (none in horizon)\n")
  }

  input.stdout.write("tui: granary chat --tui  # requires a TTY\n")
  return { exitCode: 0 }
}

export async function runSkipCommand(input: {
  granaryHome: string
  args: string[]
  stdout: { write(text: string): void }
}): Promise<{ exitCode: number }> {
  const eventId = input.args[1]
  if (!eventId) {
    input.stdout.write("Usage: granary skip <calendar-event-id>\n")
    return { exitCode: 1 }
  }
  return withDaemonRequest({
    granaryHome: input.granaryHome,
    stdout: input.stdout,
    request: { op: "skip", eventId },
    onOk: () => ({ exitCode: 0, message: `Skipped ${eventId}` }),
  })
}

export async function runStopCommand(input: {
  granaryHome: string
  stdout: { write(text: string): void }
}): Promise<{ exitCode: number }> {
  return withDaemonRequest({
    granaryHome: input.granaryHome,
    stdout: input.stdout,
    request: { op: "stop" },
    onConnectionError: "Granary daemon is not running.",
    onOk: (response) => ({
      exitCode: 0,
      message: `Stopped recording ${response.meetingId ?? ""}`.trim(),
    }),
  })
}

export async function runSnoozeCommand(input: {
  granaryHome: string
  args: string[]
  stdout: { write(text: string): void }
}): Promise<{ exitCode: number }> {
  const eventId = input.args[1]
  if (!eventId) {
    input.stdout.write("Usage: granary snooze <calendar-event-id> [minutes]\n")
    return { exitCode: 1 }
  }
  const minutes = Number(input.args[2]) || 10
  return withDaemonRequest({
    granaryHome: input.granaryHome,
    stdout: input.stdout,
    request: { op: "snooze", eventId, minutes },
    onOk: () => ({ exitCode: 0, message: `Snoozed ${eventId} for ${minutes}m` }),
  })
}

export async function runDaemonRecordCommand(input: {
  granaryHome: string
  args: string[]
  stdout: { write(text: string): void }
}): Promise<{ exitCode: number }> {
  const title = input.args.slice(1).join(" ") || "Meeting"
  return withDaemonRequest({
    granaryHome: input.granaryHome,
    stdout: input.stdout,
    request: { op: "record", title },
    onOk: (response) => ({ exitCode: 0, message: `Recording ${response.meetingId}` }),
  })
}
