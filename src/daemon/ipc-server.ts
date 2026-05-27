import { mkdir, unlink } from "node:fs/promises"
import { type Server, type Socket, createServer } from "node:net"

import { loadGranaryConfig } from "../config/granary-config"
import { readActiveCapture } from "./active-capture-file"
import { buildAgenda, loadConferenceEvents } from "./agenda"
import { startMeetingCapture, stopMeetingCapture } from "./capture-control"
import { type EventDecision, daemonSocketPath, readDaemonState, writeDaemonState } from "./daemon-state"
import { type IpcRequest, type IpcResponse, formatIpcResponse, parseIpcRequest } from "./ipc-protocol"

export type DaemonHost = {
  granaryHome: string
  env: Record<string, string | undefined>
  shutdown: () => void
}

export async function startIpcServer(host: DaemonHost): Promise<Server> {
  const socketPath = daemonSocketPath(host.granaryHome)
  await mkdir(host.granaryHome, { recursive: true })
  try {
    await unlink(socketPath)
  } catch {
    // ignore missing
  }

  const server = createServer((socket) => {
    socket.on("error", (err) => {
      console.error(`Socket connection error: ${err.message}`)
    })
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

async function updateEventState(
  host: DaemonHost,
  eventId: string,
  patch: { status: EventDecision; snoozeUntil?: string },
): Promise<IpcResponse> {
  const state = await readDaemonState(host.granaryHome)
  state.events[eventId] = patch
  await writeDaemonState(host.granaryHome, state)
  return { ok: true, agenda: await currentAgenda(host) }
}

async function handleAgenda(_host: DaemonHost, _request: Extract<IpcRequest, { op: "agenda" }>): Promise<IpcResponse> {
  return { ok: true, agenda: await currentAgenda(_host) }
}

async function handleRecord(host: DaemonHost, request: Extract<IpcRequest, { op: "record" }>): Promise<IpcResponse> {
  const config = await loadGranaryConfig(host.granaryHome)
  let title = request.title ?? "Meeting"
  if (request.eventId) {
    const events = await loadConferenceEvents(host.granaryHome).catch(() => [])
    const match = events.find((event) => event.id === request.eventId)
    if (match) title = match.title
  }
  const result = await startMeetingCapture({
    granaryHome: host.granaryHome,
    env: host.env,
    title,
    eventId: request.eventId,
    includeVideo: Boolean(config.daemon?.captureVideo),
  })
  if (request.eventId) {
    const state = await readDaemonState(host.granaryHome)
    state.events[request.eventId] = { status: "recording" }
    state.recordingEventId = request.eventId
    await writeDaemonState(host.granaryHome, state)
  }
  return { ok: true, meetingId: result.meetingId, agenda: await currentAgenda(host) }
}

async function handleSkip(host: DaemonHost, request: Extract<IpcRequest, { op: "skip" }>): Promise<IpcResponse> {
  if (!request.eventId) return { ok: false, error: "missing eventId" }
  return updateEventState(host, request.eventId, { status: "skipped" })
}

async function handleSnooze(host: DaemonHost, request: Extract<IpcRequest, { op: "snooze" }>): Promise<IpcResponse> {
  if (!request.eventId) return { ok: false, error: "missing eventId" }
  const minutes = request.minutes ?? 10
  const snoozeUntil = new Date(Date.now() + minutes * 60_000).toISOString()
  return updateEventState(host, request.eventId, { status: "pending", snoozeUntil })
}

async function handleStop(host: DaemonHost, _request: Extract<IpcRequest, { op: "stop" }>): Promise<IpcResponse> {
  const capture = await readActiveCapture(host.granaryHome)
  const result = await stopMeetingCapture({ granaryHome: host.granaryHome, env: host.env })
  const state = await readDaemonState(host.granaryHome)
  const eventId = capture?.eventId ?? state.recordingEventId
  if (eventId) state.events[eventId] = { status: "done" }
  state.recordingEventId = undefined
  await writeDaemonState(host.granaryHome, state)
  return { ok: true, meetingId: result.meetingId, agenda: await currentAgenda(host) }
}

async function handleShutdown(host: DaemonHost, _request: Extract<IpcRequest, { op: "shutdown" }>): Promise<IpcResponse> {
  host.shutdown()
  return { ok: true }
}

async function dispatch(host: DaemonHost, request: IpcRequest): Promise<IpcResponse> {
  try {
    switch (request.op) {
      case "agenda":
        return await handleAgenda(host, request)
      case "record":
        return await handleRecord(host, request)
      case "skip":
        return await handleSkip(host, request)
      case "snooze":
        return await handleSnooze(host, request)
      case "stop":
        return await handleStop(host, request)
      case "shutdown":
        return await handleShutdown(host, request)
      default:
        return { ok: false, error: "unknown op" }
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    return { ok: false, error: message }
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
