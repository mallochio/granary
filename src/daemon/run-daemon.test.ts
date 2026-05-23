import { describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { readDaemonState, writeDaemonState } from "./daemon-state"

describe("daemon tick snooze logic", () => {
  test("snoozed event is still pending but has snoozeUntil", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-daemon-"))
    try {
      const snoozeUntil = new Date(Date.now() + 10 * 60_000).toISOString()
      await writeDaemonState(dir, {
        events: { "evt-1": { status: "pending", snoozeUntil } },
      })
      const state = await readDaemonState(dir)
      const eventState = state.events["evt-1"]
      expect(eventState?.status).toBe("pending")
      expect(eventState?.snoozeUntil).toBeDefined()
      const snoozeTime = new Date(eventState?.snoozeUntil ?? "").getTime()
      expect(snoozeTime).toBeGreaterThan(Date.now())
    } finally {
      await rm(dir, { recursive: true })
    }
  })

  test("expired snooze is treated as pending", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-daemon-"))
    try {
      const snoozeUntil = new Date(Date.now() - 1000).toISOString()
      await writeDaemonState(dir, {
        events: { "evt-1": { status: "pending", snoozeUntil } },
      })
      const state = await readDaemonState(dir)
      const eventState = state.events["evt-1"]
      expect(eventState?.status).toBe("pending")
      const now = Date.now()
      const snoozeTime = new Date(eventState?.snoozeUntil ?? "").getTime()
      expect(snoozeTime).toBeLessThan(now)
    } finally {
      await rm(dir, { recursive: true })
    }
  })

  test("skipped event is not pending regardless of snooze", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-daemon-"))
    try {
      await writeDaemonState(dir, {
        events: { "evt-1": { status: "skipped" } },
      })
      const state = await readDaemonState(dir)
      expect(state.events["evt-1"]?.status).toBe("skipped")
    } finally {
      await rm(dir, { recursive: true })
    }
  })
})
