import { loadGranaryConfig } from "../config/granary-config"
import { readActiveCapture } from "./active-capture-file"
import { loadConferenceEvents } from "./agenda"
import { startMeetingCapture, stopMeetingCapture } from "./capture-control"
import { daemonPidPath, readDaemonState, writeDaemonState } from "./daemon-state"
import { startIpcServer, stopIpcServer } from "./ipc-server"
import { resolveTickAction } from "./resolve-tick-action"

export async function runGranaryDaemon(input: {
  granaryHome: string
  env: Record<string, string | undefined>
}): Promise<number> {
  let running = true
  const shutdown = () => { running = false }

  const server = await startIpcServer({
    granaryHome: input.granaryHome,
    env: input.env,
    shutdown,
  })

  await Bun.write(daemonPidPath(input.granaryHome), `${process.pid}\n`)

  const config = await loadGranaryConfig(input.granaryHome)
  const pollMs = Number(config.daemon?.pollIntervalMs) || 60_000

  while (running) {
    try {
      await tickCalendar(input)
    } catch (err) {
      console.error("[daemon] tick error:", err)
    }
    await sleep(pollMs)
  }

  await stopIpcServer(server, input.granaryHome)
  try {
    await Bun.write(daemonPidPath(input.granaryHome), "")
  } catch {
    // ignore
  }
  return 0
}

async function tickCalendar(input: { granaryHome: string; env: Record<string, string | undefined> }) {
  const config = await loadGranaryConfig(input.granaryHome)
  const now = new Date()
  const state = await readDaemonState(input.granaryHome)
  state.lastPollAt = now.toISOString()

  let events: Awaited<ReturnType<typeof loadConferenceEvents>> = []
  try {
    events = await loadConferenceEvents(input.granaryHome, now)
    state.lastCalendarError = undefined
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    state.lastCalendarError = message
    console.error("[daemon] calendar fetch failed:", message)
  }
  await writeDaemonState(input.granaryHome, state)

  const capture = await readActiveCapture(input.granaryHome)
  const action = resolveTickAction({ now, events, state, capture, config })

  if (action.type === "none") return

  if (action.type === "stop_capture") {
    await stopMeetingCapture({ granaryHome: input.granaryHome, env: input.env })
    if (action.eventId) {
      const freshState = await readDaemonState(input.granaryHome)
      freshState.events[action.eventId] = { status: "done" }
      freshState.recordingEventId = undefined
      await writeDaemonState(input.granaryHome, freshState)
    }
    return
  }

  await startMeetingCapture({
    granaryHome: input.granaryHome,
    env: input.env,
    title: action.event.title,
    eventId: action.event.id,
    includeVideo: action.includeVideo,
  })
  const freshState = await readDaemonState(input.granaryHome)
  freshState.events[action.event.id] = { status: "recording" }
  freshState.recordingEventId = action.event.id
  await writeDaemonState(input.granaryHome, freshState)
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
