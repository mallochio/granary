import { mkdir } from "node:fs/promises"
import { join } from "node:path"

import type { ExtensionHost } from "../extension-api/extension-host"
import type { ExtensionRegistry } from "../extension-api/extension-registry"
import { clearActiveMeetSession, getActiveMeetSession, setActiveMeetSession } from "../meet-agent/active-meet-store"
import { parseCalendarEvents, upcomingMeetings } from "../meet-agent/calendar-source"
import { createCaptureSession, startCaptureSession, stopCaptureSession } from "../meet-agent/capture-session"
import { finalizeCapturedMeeting } from "../meet-agent/finish-capture"
import type { MeetingMemoryStore } from "../memory/memory-store"
import { updateMeetingIndex } from "../storage/update-meeting-index"
import type { ProviderConfig } from "./provider-config"
import { runCli } from "./run-cli"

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
}): Promise<{ exitCode: number }> {
  const subcommand = input.args[1]

  if (subcommand === "watch") {
    const icsPath = input.args[2]
    if (!icsPath) {
      input.stdout.write("Usage: granary meet watch <calendar.ics>\n")
      return { exitCode: 1 }
    }
    const events = parseCalendarEvents(await Bun.file(icsPath).text())
    const upcoming = upcomingMeetings(events, new Date())
    if (upcoming.length === 0) {
      input.stdout.write("No upcoming meetings in the next hour.\n")
      return { exitCode: 0 }
    }
    for (const event of upcoming) {
      input.stdout.write(`${event.startAt.toISOString()}\t${event.title}\n`)
    }
    return { exitCode: 0 }
  }

  if (subcommand === "start") {
    const title = input.args.slice(2).join(" ") || "Meeting"
    const includeVideo = input.args.includes("--video")
    const meetingId = crypto.randomUUID()
    const meetingPath = join(input.granaryHome, "meetings", meetingId)
    await mkdir(join(meetingPath, "media"), { recursive: true })

    const media = includeVideo
      ? { kind: "video" as const, originalPath: "media/original.mp4" }
      : { kind: "audio" as const, originalPath: "media/original.wav" }

    const now = new Date().toISOString()
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: meetingId,
      title,
      status: "imported",
      sourceMediaPath: "capture",
      localPath: meetingPath,
      createdAt: now,
      updatedAt: now,
      speakers: [],
      media,
    }, null, 2))

    const session = createCaptureSession({
      meetingId,
      meetingPath,
      title,
      platform: input.platform,
      includeVideo,
    })
    await startCaptureSession(session, input.runCommand)
    setActiveMeetSession(meetingId, session.id)

    if (input.extensionHost) {
      const meeting = await Bun.file(join(meetingPath, "meeting.json")).json()
      await input.extensionHost.emit({ name: "meeting.imported", meeting: meeting as never, meetingPath })
    }

    input.stdout.write(`Recording ${title} (${meetingId})\n`)
    return { exitCode: 0 }
  }

  if (subcommand === "stop") {
    const active = getActiveMeetSession()
    if (!active) {
      input.stdout.write("No active meet capture. Run: granary meet start <title>\n")
      return { exitCode: 1 }
    }

    const meetingPath = join(input.granaryHome, "meetings", active.meetingId)
    await stopCaptureSession(active.sessionId, { meetingPath, endedAt: new Date().toISOString() })

    const meeting = await Bun.file(join(meetingPath, "meeting.json")).json() as { media: { kind: "video" | "audio" } }
    await finalizeCapturedMeeting({ meetingPath, mediaKind: meeting.media.kind })
    await updateMeetingIndex(meetingPath, { status: "imported" })
    clearActiveMeetSession()

    input.stdout.write(`Stopped capture for ${active.meetingId}\n`)

    if (input.autoProcess !== false && input.registry && input.providerConfig) {
      input.stdout.write("Processing meeting...\n")
      await runCli(["process", active.meetingId], {
        granaryHome: input.granaryHome,
        runCommand: input.runCommand,
        registry: input.registry,
        extensionHost: input.extensionHost,
        providerConfig: input.providerConfig,
        memoryStore: input.memoryStore,
      })
    }

    return { exitCode: 0 }
  }

  input.stdout.write("Usage: granary meet watch <calendar.ics> | granary meet start [title] [--video] | granary meet stop\n")
  return { exitCode: 1 }
}
