import { Database } from "bun:sqlite"
import { join } from "node:path"

import type { ExtensionHost } from "../extension-api/extension-host"
import type { ExtensionRegistry } from "../extension-api/extension-registry"
import { getActiveMeetSession } from "../meet-agent/active-meet-store"
import { parseCalendarEvents, upcomingMeetings } from "../meet-agent/calendar-source"
import { startMeetingCapture, stopMeetingCapture } from "../daemon/capture-control"
import type { MeetingMemoryStore } from "../memory/memory-store"
import type { ProviderConfig } from "./provider-config"

export async function runMeetCommand(input: {
  granaryHome: string
  args: string[]
  stdout: { write(text: string): void }
  runCommand: (command: string[]) => Promise<void>
  platform: NodeJS.Platform
  autoProcess?: boolean
  extensionHost?: ExtensionHost
  registry?: ExtensionRegistry
  providerConfig?: ProviderConfig
  memoryStore?: MeetingMemoryStore
  env?: Record<string, string | undefined>
}): Promise<{ exitCode: number }> {
  const subcommand = input.args[1]
  const env = input.env ?? {}

  if (subcommand === "watch") {
    const icsPath = input.args[2]
    if (!icsPath) {
      input.stdout.write("Usage: granary meet watch <calendar.ics>\n")
      return { exitCode: 1 }
    }
    const events = parseCalendarEvents(await Bun.file(icsPath).text())
    const upcoming = upcomingMeetings(events, new Date())
    if (upcoming.length === 0) {
      input.stdout.write("No upcoming conference meetings.\n")
      return { exitCode: 0 }
    }
    for (const event of upcoming) {
      input.stdout.write(`${event.startAt.toISOString()}\t${event.title}\t${event.conferenceUrl ?? ""}\n`)
    }
    return { exitCode: 0 }
  }

  if (subcommand === "start") {
    const title = input.args.slice(2).filter((value) => value !== "--video").join(" ") || "Meeting"
    const includeVideo = input.args.includes("--video")
    const result = await startMeetingCapture({
      granaryHome: input.granaryHome,
      env,
      title,
      includeVideo,
      runCommand: input.runCommand,
    })
    input.stdout.write(`Recording ${title} (${result.meetingId})\n`)
    return { exitCode: 0 }
  }

  if (subcommand === "stop") {
    if (!getActiveMeetSession()) {
      input.stdout.write("No active meet capture. Run: granary meet start <title>\n")
      return { exitCode: 1 }
    }
    const result = await stopMeetingCapture({
      granaryHome: input.granaryHome,
      env,
      autoProcess: input.autoProcess,
      runCommand: input.runCommand,
    })
    input.stdout.write(`Stopped capture for ${result.meetingId}\n`)
    return { exitCode: 0 }
  }

  input.stdout.write("Usage: granary meet watch <calendar.ics> | granary meet start [title] [--video] | granary meet stop\n")
  return { exitCode: 1 }
}
