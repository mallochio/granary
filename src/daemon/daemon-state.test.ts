import { describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
  daemonPidPath,
  daemonSocketPath,
  daemonStatePath,
  readDaemonState,
  writeDaemonState,
} from "./daemon-state"

describe("daemon-state", () => {
  test("readDaemonState returns empty state when file missing", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-test-"))
    try {
      const state = await readDaemonState(dir)
      expect(state).toEqual({ events: {} })
    } finally {
      await rm(dir, { recursive: true })
    }
  })

  test("writeDaemonState and readDaemonState round-trips", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-test-"))
    try {
      await writeDaemonState(dir, {
        events: { "evt-1": { status: "skipped" }, "evt-2": { status: "pending", snoozeUntil: "2026-01-01T00:10:00Z" } },
        recordingEventId: "evt-3",
        lastPollAt: "2026-01-01T00:00:00Z",
      })
      const state = await readDaemonState(dir)
      expect(state.events["evt-1"]?.status).toBe("skipped")
      expect(state.events["evt-2"]?.snoozeUntil).toBe("2026-01-01T00:10:00Z")
      expect(state.recordingEventId).toBe("evt-3")
      expect(state.lastPollAt).toBe("2026-01-01T00:00:00Z")
    } finally {
      await rm(dir, { recursive: true })
    }
  })

  test("daemonStatePath returns path under granaryHome", () => {
    expect(daemonStatePath("/tmp/g")).toBe("/tmp/g/daemon-state.json")
  })

  test("daemonSocketPath returns sock path", () => {
    expect(daemonSocketPath("/tmp/g")).toBe("/tmp/g/granary.sock")
  })

  test("daemonPidPath returns pid path", () => {
    expect(daemonPidPath("/tmp/g")).toBe("/tmp/g/daemon.pid")
  })
})
