import { Database } from "bun:sqlite"
import { join } from "node:path"

import { getConfigValue, loadGranaryConfig, saveGranaryConfig, setConfigValue } from "../config/granary-config"
import { loadExtensionHost } from "../extension-api/load-extension-host"
import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import { FileMeetingStore } from "../storage/file-meeting-store"
import { detectMeetingMedia } from "../storage/meeting-media"
import { createFfprobeRunner } from "../utils/ffprobe-runner"
import { parseIcsMeetingMetadata } from "./import-ics"
import { runMeetCommand } from "./meet-commands"
import { buildOpenMediaCommand } from "./open-media"
import { resolveProviderConfig } from "./provider-config"
import { runCli } from "./run-cli"
import { createShellCommandRunner } from "./shell-command-runner"

export type CmdCtx = {
  granaryHome: string
  env: Record<string, string | undefined>
  stdout: { write(text: string): void }
  runShellCommand?: (command: string[]) => Promise<void>
  runCli?: typeof runCli
}

export async function runMeet(ctx: CmdCtx, args: string[]) {
  const host = await loadExtensionHost(ctx.env, ctx.granaryHome)
  return runMeetCommand({
    granaryHome: ctx.granaryHome,
    args,
    stdout: ctx.stdout,
    runCommand: ctx.runShellCommand ?? createShellCommandRunner(),
    platform: process.platform,
    extensionHost: host,
    registry: host.registry,
    providerConfig: resolveProviderConfig(ctx.env),
    memoryStore: new SqliteMemoryStore(new Database(join(ctx.granaryHome, "memory.db"))),
    runCli: ctx.runCli ?? runCli,
  })
}

export async function runConfig(ctx: CmdCtx, args: string[]) {
  if (args[1] === "set" && args[2] && args[3] !== undefined) {
    const current = await loadGranaryConfig(ctx.granaryHome)
    await saveGranaryConfig(ctx.granaryHome, setConfigValue(current, args[2], args.slice(3).join(" ")))
    ctx.stdout.write(`Set ${args[2]}\n`)
    return { exitCode: 0 }
  }
  if (args[1] === "get" && args[2]) {
    const current = await loadGranaryConfig(ctx.granaryHome)
    ctx.stdout.write(`${getConfigValue(current, args[2]) ?? ""}\n`)
    return { exitCode: 0 }
  }
  ctx.stdout.write("Usage: granary config set <key> <value> | granary config get <key>\n")
  return { exitCode: 1 }
}

export async function runOpenMedia(ctx: CmdCtx, args: string[]) {
  const meetingId = args[1]
  if (!meetingId) {
    ctx.stdout.write("Usage: granary open-media <meeting-id> [--at 00:13:42]\n")
    return { exitCode: 1 }
  }
  const atIdx = args.indexOf("--at")
  const atMs = atIdx >= 0 ? parseAtMs(args[atIdx + 1]) : 0
  const meetingPath = join(ctx.granaryHome, "meetings", meetingId)
  const command = buildOpenMediaCommand({
    meetingPath,
    media: await detectMeetingMedia(meetingPath),
    atMs,
    platform: process.platform,
  })
  ctx.stdout.write(`${command.join(" ")}\n`)
  if (ctx.runShellCommand) await ctx.runShellCommand(command)
  return { exitCode: 0 }
}

export async function runImportIcs(ctx: CmdCtx, args: string[]) {
  const icsPath = args[1]
  if (!icsPath) {
    ctx.stdout.write("Usage: granary import-ics <file.ics> [media-path]\n")
    return { exitCode: 1 }
  }
  const meta = parseIcsMeetingMetadata(await Bun.file(icsPath).text())
  const mediaPath = args[2]
  if (!mediaPath) {
    ctx.stdout.write(`${meta.title}\nattendees: ${meta.attendees.join(", ")}\n`)
    return { exitCode: 0 }
  }
  const store = new FileMeetingStore(join(ctx.granaryHome, "meetings"), createFfprobeRunner())
  const meeting = await store.importMedia(mediaPath, { id: crypto.randomUUID(), title: meta.title })
  ctx.stdout.write(`${meeting.id}\n`)
  return { exitCode: 0 }
}

export async function runRecord(ctx: CmdCtx, args: string[]) {
  if (process.platform !== "darwin") {
    ctx.stdout.write(
      "Recording is only supported on macOS. Use: granary import <media-path> or granary meet start <title>\n",
    )
    return { exitCode: 1 }
  }
  ctx.stdout.write(
    "granary record is experimental. Use: granary meet start [title] [--video]  then  granary meet stop\n",
  )
  if (args[1]) return runMeet(ctx, ["meet", "start", ...args.slice(1)])
  return { exitCode: 0 }
}

function parseAtMs(value?: string): number {
  if (!value) return 0
  const parts = value.split(":").map(Number)
  if (parts.length === 3) {
    const [h, m, s] = parts
    return ((h * 60 + m) * 60 + s) * 1000
  }
  if (parts.length === 2) {
    const [m, s] = parts
    return (m * 60 + s) * 1000
  }
  return Number(value) || 0
}
