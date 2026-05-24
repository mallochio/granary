import { describe, expect, test } from "bun:test"

import { resolveTickAction } from "./resolve-tick-action"

function event(id: string, startMs: number, endMs: number) {
  return {
    id,
    title: "Standup",
    startAt: new Date(startMs),
    endAt: new Date(endMs),
  }
}

describe("resolveTickAction", () => {
  const now = new Date("2026-05-24T10:00:00Z")
  const config = { daemon: { autoRecord: "on" as const, leadMinutes: 2, captureVideo: false } }

  test("returns none when autoRecord is off", () => {
    const action = resolveTickAction({
      now,
      events: [event("e1", now.getTime() + 60_000, now.getTime() + 3_600_000)],
      state: { events: {} },
      capture: null,
      config: { daemon: { autoRecord: "off" } },
    })
    expect(action).toEqual({ type: "none" })
  })

  test("stops capture when linked event has ended", () => {
    const action = resolveTickAction({
      now,
      events: [event("e1", now.getTime() - 3_600_000, now.getTime() - 1000)],
      state: { events: {} },
      capture: {
        meetingId: "m1",
        sessionId: "s1",
        title: "Standup",
        eventId: "e1",
        startedAt: now.toISOString(),
      },
      config,
    })
    expect(action).toEqual({ type: "stop_capture", eventId: "e1" })
  })

  test("ignores snoozed pending events", () => {
    const action = resolveTickAction({
      now,
      events: [event("e1", now.getTime() + 60_000, now.getTime() + 3_600_000)],
      state: {
        events: {
          e1: { status: "pending", snoozeUntil: new Date(now.getTime() + 600_000).toISOString() },
        },
      },
      capture: null,
      config,
    })
    expect(action).toEqual({ type: "none" })
  })

  test("ignores skipped events", () => {
    const action = resolveTickAction({
      now,
      events: [event("e1", now.getTime() + 60_000, now.getTime() + 3_600_000)],
      state: { events: { e1: { status: "skipped" } } },
      capture: null,
      config,
    })
    expect(action).toEqual({ type: "none" })
  })

  test("starts capture for pending event in lead window when autoRecord is on", () => {
    const calendarEvent = event("e1", now.getTime() + 60_000, now.getTime() + 3_600_000)
    const action = resolveTickAction({
      now,
      events: [calendarEvent],
      state: { events: {} },
      capture: null,
      config,
    })
    expect(action).toEqual({ type: "start_capture", event: calendarEvent, includeVideo: false })
  })

  test("does not auto-start when autoRecord is prompt", () => {
    const action = resolveTickAction({
      now,
      events: [event("e1", now.getTime() + 60_000, now.getTime() + 3_600_000)],
      state: { events: {} },
      capture: null,
      config: { daemon: { autoRecord: "prompt", leadMinutes: 2 } },
    })
    expect(action).toEqual({ type: "none" })
  })
})
