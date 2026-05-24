import type { GranaryConfig } from "../config/granary-config"
import type { CalendarEvent } from "../meet-agent/calendar-source"
import type { ActiveCapture } from "./active-capture-file"
import type { DaemonState } from "./daemon-state"

export type TickAction =
  | { type: "none" }
  | { type: "stop_capture"; eventId?: string }
  | { type: "start_capture"; event: CalendarEvent; includeVideo: boolean }

export function resolveTickAction(input: {
  now: Date
  events: CalendarEvent[]
  state: DaemonState
  capture: ActiveCapture | null | undefined
  config: GranaryConfig
}): TickAction {
  const autoRecord = input.config.daemon?.autoRecord ?? "prompt"
  if (autoRecord === "off") return { type: "none" }

  const capture = input.capture ?? null
  if (capture) {
    const event = input.events.find((item) => item.id === capture.eventId)
    if (event && input.now.getTime() >= event.endAt.getTime()) {
      return { type: "stop_capture", eventId: capture.eventId }
    }
    return { type: "none" }
  }

  const leadMs = (Number(input.config.daemon?.leadMinutes) || 2) * 60_000
  for (const event of input.events) {
    const eventState = input.state.events[event.id]
    const decision = eventState?.status ?? "pending"
    if (decision !== "pending") continue
    if (eventState?.snoozeUntil && input.now.getTime() < new Date(eventState.snoozeUntil).getTime()) {
      continue
    }
    const startsIn = event.startAt.getTime() - input.now.getTime()
    if (startsIn > leadMs || startsIn < -5 * 60_000) continue
    if (autoRecord !== "on") continue
    return {
      type: "start_capture",
      event,
      includeVideo: Boolean(input.config.daemon?.captureVideo),
    }
  }

  return { type: "none" }
}
