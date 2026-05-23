import { spawnSync } from "node:child_process"
import { homedir } from "node:os"
import { join } from "node:path"

import { readActiveCapture } from "../daemon/active-capture-file"
import { daemonPidPath } from "../daemon/daemon-state"
import { runGranaryDaemon } from "../daemon/run-daemon"
import { daemonRequest, fetchAgenda, isDaemonConnectionError } from "./daemon-client"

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
  input.stdout.write(`daemon: ${pid.trim() ? `running (pid ${pid.trim()})` : "stopped"}\n`)
  if (capture) {
    input.stdout.write(`recording: ${capture.title} (${capture.meetingId})\n`)
  } else {
    input.stdout.write("recording: idle\n")
  }

  const agenda = await fetchAgenda(input.granaryHome)
  if (agenda?.events.length) {
    input.stdout.write("upcoming:\n")
    for (const event of agenda.events.slice(0, 5)) {
      const mins = Math.round(event.startsInMs / 60_000)
      input.stdout.write(`  ${event.title} — ${mins >= 0 ? `in ${mins}m` : "started"} [${event.status}]\n`)
    }
  }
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
  try {
    const response = await daemonRequest(input.granaryHome, { op: "skip", eventId })
    if (!response.ok) {
      input.stdout.write(`${response.error}\n`)
      return { exitCode: 1 }
    }
    input.stdout.write(`Skipped ${eventId}\n`)
    return { exitCode: 0 }
  } catch (err) {
    if (isDaemonConnectionError(err)) {
      input.stdout.write("Granary daemon is not running. Start with: granary daemon run\n")
      return { exitCode: 1 }
    }
    throw err
  }
}

export async function runStopCommand(input: {
  granaryHome: string
  stdout: { write(text: string): void }
}): Promise<{ exitCode: number }> {
  try {
    const response = await daemonRequest(input.granaryHome, { op: "stop" })
    if (!response.ok) {
      input.stdout.write(`${response.error}\n`)
      return { exitCode: 1 }
    }
    input.stdout.write(`Stopped recording ${response.meetingId ?? ""}\n`)
    return { exitCode: 0 }
  } catch (err) {
    if (isDaemonConnectionError(err)) {
      input.stdout.write("Granary daemon is not running.\n")
      return { exitCode: 1 }
    }
    throw err
  }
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
  try {
    const response = await daemonRequest(input.granaryHome, { op: "snooze", eventId, minutes })
    if (!response.ok) {
      input.stdout.write(`${response.error}\n`)
      return { exitCode: 1 }
    }
    input.stdout.write(`Snoozed ${eventId} for ${minutes}m\n`)
    return { exitCode: 0 }
  } catch (err) {
    if (isDaemonConnectionError(err)) {
      input.stdout.write("Granary daemon is not running. Start with: granary daemon run\n")
      return { exitCode: 1 }
    }
    throw err
  }
}

export async function runDaemonRecordCommand(input: {
  granaryHome: string
  args: string[]
  stdout: { write(text: string): void }
}): Promise<{ exitCode: number }> {
  const title = input.args.slice(1).join(" ") || "Meeting"
  try {
    const response = await daemonRequest(input.granaryHome, { op: "record", title })
    if (!response.ok) {
      input.stdout.write(`${response.error}\n`)
      return { exitCode: 1 }
    }
    input.stdout.write(`Recording ${response.meetingId}\n`)
    return { exitCode: 0 }
  } catch (err) {
    if (isDaemonConnectionError(err)) {
      input.stdout.write("Granary daemon is not running. Start with: granary daemon run\n")
      return { exitCode: 1 }
    }
    throw err
  }
}
