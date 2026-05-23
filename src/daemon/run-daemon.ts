import { loadGranaryConfig } from "../config/granary-config"
import { readActiveCapture } from "./active-capture-file"
import { loadConferenceEvents } from "./agenda"
import { stopMeetingCapture } from "./capture-control"
import { daemonPidPath, readDaemonState, writeDaemonState } from "./daemon-state"
import { startIpcServer, stopIpcServer } from "./ipc-server"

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
  const autoRecord = config.daemon?.autoRecord ?? "prompt"
  if (autoRecord === "off") return

  const now = new Date()
  const events = await loadConferenceEvents(input.granaryHome, now).catch(() => [])
  const state = await readDaemonState(input.granaryHome)
  state.lastPollAt = now.toISOString()
  await writeDaemonState(input.granaryHome, state)

  const capture = await readActiveCapture(input.granaryHome)
  if (capture) {
    const event = events.find((item) => item.id === capture.eventId)
    if (event && now.getTime() >= event.endAt.getTime()) {
      await stopMeetingCapture({ granaryHome: input.granaryHome, env: input.env })
      if (capture.eventId) {
        const freshState = await readDaemonState(input.granaryHome)
        freshState.events[capture.eventId] = { status: "done" }
        freshState.recordingEventId = undefined
        await writeDaemonState(input.granaryHome, freshState)
      }
    }
    return
  }

  const leadMs = (Number(config.daemon?.leadMinutes) || 2) * 60_000
  for (const event of events) {
    const eventState = state.events[event.id]
    const decision = eventState?.status ?? "pending"
    if (decision !== "pending") continue
    if (eventState?.snoozeUntil && now.getTime() < new Date(eventState.snoozeUntil).getTime()) continue
    const startsIn = event.startAt.getTime() - now.getTime()
    if (startsIn > leadMs || startsIn < -5 * 60_000) continue
    if (autoRecord !== "on") continue
    await import("./capture-control").then(({ startMeetingCapture }) =>
      startMeetingCapture({
        granaryHome: input.granaryHome,
        env: input.env,
        title: event.title,
        eventId: event.id,
        includeVideo: Boolean(config.daemon?.captureVideo),
      }),
    )
    state.events[event.id] = { status: "recording" }
    state.recordingEventId = event.id
    await writeDaemonState(input.granaryHome, state)
    break
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
