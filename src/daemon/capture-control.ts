import { Database } from "bun:sqlite"
import { mkdir } from "node:fs/promises"
import { join } from "node:path"

import { resolveProviderConfig } from "../cli/provider-config"
import { runCli } from "../cli/run-cli"
import { createShellCommandRunner } from "../cli/shell-command-runner"
import { loadGranaryConfig } from "../config/granary-config"
import { loadExtensionHost } from "../extension-api/load-extension-host"
import { clearActiveMeetSession, getActiveMeetSession, setActiveMeetSession } from "../meet-agent/active-meet-store"
import { createCaptureSession, startCaptureSession, stopCaptureSession } from "../meet-agent/capture-session"
import { finalizeCapturedMeeting } from "../meet-agent/finish-capture"
import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import { updateMeetingIndex } from "../storage/update-meeting-index"
import { clearActiveCapture, writeActiveCapture } from "./active-capture-file"
import { processQueue } from "./process-queue"

export async function startMeetingCapture(input: {
  granaryHome: string
  env: Record<string, string | undefined>
  title: string
  eventId?: string
  attendees?: string[]
  includeVideo?: boolean
  runCommand?: (command: string[]) => Promise<void>
}): Promise<{ meetingId: string; sessionId: string }> {
  const active = getActiveMeetSession()
  if (active) throw new Error(`Already recording meeting ${active.meetingId}`)

  const meetingId = crypto.randomUUID()
  const meetingPath = join(input.granaryHome, "meetings", meetingId)
  await mkdir(join(meetingPath, "media"), { recursive: true })

  const includeVideo = input.includeVideo ?? false
  const media = includeVideo
    ? { kind: "video" as const, originalPath: "media/original.mp4" }
    : { kind: "audio" as const, originalPath: "media/original.wav" }

  const now = new Date().toISOString()
  await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
    id: meetingId,
    title: input.title,
    status: "imported",
    sourceMediaPath: "capture",
    localPath: meetingPath,
    createdAt: now,
    updatedAt: now,
    speakers: [],
    media,
    calendarEventId: input.eventId,
    attendees: input.attendees,
  }, null, 2))

  const session = createCaptureSession({
    meetingId,
    meetingPath,
    title: input.title,
    platform: process.platform,
    includeVideo,
  })
  await startCaptureSession(session, input.runCommand)
  setActiveMeetSession(meetingId, session.id)

  const host = await loadExtensionHost(input.env, input.granaryHome)
  const meeting = await Bun.file(join(meetingPath, "meeting.json")).json()
  await host.emit({ name: "meeting.imported", meeting: meeting as never, meetingPath })

  await writeActiveCapture(input.granaryHome, {
    meetingId,
    sessionId: session.id,
    title: input.title,
    eventId: input.eventId,
    startedAt: now,
  })

  return { meetingId, sessionId: session.id }
}

export async function stopMeetingCapture(input: {
  granaryHome: string
  env: Record<string, string | undefined>
  autoProcess?: boolean
  runCommand?: (command: string[]) => Promise<void>
}): Promise<{ meetingId: string }> {
  const active = getActiveMeetSession()
  if (!active) throw new Error("No active recording")

  const meetingPath = join(input.granaryHome, "meetings", active.meetingId)
  await stopCaptureSession(active.sessionId, { meetingPath, endedAt: new Date().toISOString() })

  const meeting = await Bun.file(join(meetingPath, "meeting.json")).json() as { media: { kind: "video" | "audio" } }
  
  let finalizeError: Error | undefined
  try {
    await finalizeCapturedMeeting({ meetingPath, mediaKind: meeting.media.kind })
  } catch (err) {
    finalizeError = err instanceof Error ? err : new Error(String(err))
  }

  if (finalizeError) {
    await updateMeetingIndex(meetingPath, {
      status: "failed",
      lastError: { message: `Capture finalization failed: ${finalizeError.message}`, stage: "processing" },
    })
  } else {
    await updateMeetingIndex(meetingPath, { status: "imported" })
  }

  clearActiveMeetSession()
  await clearActiveCapture(input.granaryHome)

  if (!finalizeError && input.autoProcess !== false) {
    const runCommand = input.runCommand ?? createShellCommandRunner()
    const host = await loadExtensionHost(input.env, input.granaryHome)
    const config = await loadGranaryConfig(input.granaryHome)
    if (config.daemon?.autoProcess !== false) {
      processQueue.enqueue(active.meetingId, () =>
        runCli(["process", active.meetingId], {
          granaryHome: input.granaryHome,
          runCommand,
          registry: host.registry,
          extensionHost: host,
          providerConfig: resolveProviderConfig(input.env, config),
          memoryStore: new SqliteMemoryStore(new Database(join(input.granaryHome, "memory.db"))),
        }).then(() => undefined),
      )
    }
  }

  if (finalizeError) {
    throw new Error(`Stopped recording but finalization failed: ${finalizeError.message}`)
  }

  return { meetingId: active.meetingId }
}
