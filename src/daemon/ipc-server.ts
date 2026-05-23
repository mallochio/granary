import { unlink } from "node:fs/promises"
import { type Server, type Socket, createServer } from "node:net"

import { loadGranaryConfig } from "../config/granary-config"
import { readActiveCapture } from "./active-capture-file"
import { buildAgenda, loadConferenceEvents } from "./agenda"
import { startMeetingCapture, stopMeetingCapture } from "./capture-control"
import { daemonSocketPath, readDaemonState, writeDaemonState } from "./daemon-state"
import { type IpcRequest, formatIpcResponse, parseIpcRequest } from "./ipc-protocol"

export type DaemonHost = {
  granaryHome: string
  env: Record<string, string | undefined>
  shutdown: () => void
}

export async function startIpcServer(host: DaemonHost): Promise<Server> {
  const socketPath = daemonSocketPath(host.granaryHome)
  try {
    await unlink(socketPath)
  } catch {
    // ignore missing
  }

  const server = createServer((socket) => {
    let buffer = ""
    socket.on("data", (chunk) => {
      buffer += chunk.toString()
      let index = buffer.indexOf("\n")
      while (index >= 0) {
        const line = buffer.slice(0, index).trim()
        buffer = buffer.slice(index + 1)
        if (line) void handleLine(host, socket, line)
        index = buffer.indexOf("\n")
      }
    })
  })

  await new Promise<void>((resolve, reject) => {
    server.listen(socketPath, () => resolve())
    server.on("error", reject)
  })

  return server
}

async function handleLine(host: DaemonHost, socket: Socket, line: string): Promise<void> {
  const request = parseIpcRequest(line)
  if (!request) {
    socket.write(formatIpcResponse({ ok: false, error: "invalid request" }))
    return
  }
  const response = await dispatch(host, request)
  socket.write(formatIpcResponse(response))
}

async function dispatch(host: DaemonHost, request: IpcRequest) {
  try {
    if (request.op === "agenda") return { ok: true as const, agenda: await currentAgenda(host) }
    if (request.op === "record") {
      const config = await loadGranaryConfig(host.granaryHome)
      let title = request.title ?? "Meeting"
      if (request.eventId) {
        const events = await loadConferenceEvents(host.granaryHome).catch(() => [])
        const match = events.find((event) => event.id === request.eventId)
        if (match) title = match.title
      }
      const includeVideo = Boolean(config.daemon?.captureVideo)
      const result = await startMeetingCapture({
        granaryHome: host.granaryHome,
        env: host.env,
        title,
        eventId: request.eventId,
        includeVideo,
      })
      if (request.eventId) {
        const state = await readDaemonState(host.granaryHome)
        state.events[request.eventId] = { status: "recording" }
        state.recordingEventId = request.eventId
        await writeDaemonState(host.granaryHome, state)
      }
      return { ok: true as const, meetingId: result.meetingId, agenda: await currentAgenda(host) }
    }
    if (request.op === "skip") {
      if (!request.eventId) {
        return { ok: false as const, error: "missing eventId" }
      }
      const state = await readDaemonState(host.granaryHome)
      state.events[request.eventId] = { status: "skipped" }
      await writeDaemonState(host.granaryHome, state)
      return { ok: true as const, agenda: await currentAgenda(host) }
    }
    if (request.op === "snooze") {
      if (!request.eventId) {
        return { ok: false as const, error: "missing eventId" }
      }
      const minutes = request.minutes ?? 10
      const snoozeUntil = new Date(Date.now() + minutes * 60_000).toISOString()
      const state = await readDaemonState(host.granaryHome)
      state.events[request.eventId] = { status: "pending", snoozeUntil }
      await writeDaemonState(host.granaryHome, state)
      return { ok: true as const, agenda: await currentAgenda(host) }
    }
    if (request.op === "stop") {
      const capture = await readActiveCapture(host.granaryHome)
      const result = await stopMeetingCapture({ granaryHome: host.granaryHome, env: host.env })
      const state = await readDaemonState(host.granaryHome)
      const eventId = capture?.eventId ?? state.recordingEventId
      if (eventId) state.events[eventId] = { status: "done" }
      state.recordingEventId = undefined
      await writeDaemonState(host.granaryHome, state)
      return { ok: true as const, meetingId: result.meetingId, agenda: await currentAgenda(host) }
    }
    if (request.op === "shutdown") {
      host.shutdown()
      return { ok: true as const }
    }
    return { ok: false as const, error: "unknown op" }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    return { ok: false as const, error: message }
  }
}

async function currentAgenda(host: DaemonHost) {
  const capture = await readActiveCapture(host.granaryHome)
  return buildAgenda({
    granaryHome: host.granaryHome,
    recording: capture
      ? { meetingId: capture.meetingId, title: capture.title, eventId: capture.eventId }
      : undefined,
  })
}

export async function stopIpcServer(server: Server, granaryHome: string): Promise<void> {
  await new Promise<void>((resolve) => server.close(() => resolve()))
  try {
    await unlink(daemonSocketPath(granaryHome))
  } catch {
    // ignore
  }
}
