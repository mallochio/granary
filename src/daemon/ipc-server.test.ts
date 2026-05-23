import { describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { connect } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { startIpcServer, stopIpcServer } from "./ipc-server"

function ipcRoundTrip(granaryHome: string, request: unknown): Promise<unknown> {
  const socketPath = join(granaryHome, "granary.sock")
  return new Promise((resolve, reject) => {
    const socket = connect(socketPath)
    let buffer = ""
    socket.on("connect", () => {
      socket.write(`${JSON.stringify(request)}\n`)
    })
    socket.on("data", (chunk) => {
      buffer += chunk.toString()
      const index = buffer.indexOf("\n")
      if (index < 0) return
      socket.end()
      try {
        resolve(JSON.parse(buffer.slice(0, index)))
      } catch {
        reject(new Error("invalid json"))
      }
    })
    socket.on("error", reject)
  })
}

describe("ipc-server", () => {
  test("agenda returns empty events when no calendar configured", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-ipc-"))
    try {
      const server = await startIpcServer({
        granaryHome: dir,
        env: {},
        shutdown: () => {},
      })
      const response = await ipcRoundTrip(dir, { op: "agenda" }) as { ok: boolean; agenda: { events: unknown[] } }
      expect(response.ok).toBe(true)
      expect(response.agenda.events).toEqual([])
      await stopIpcServer(server, dir)
    } finally {
      await rm(dir, { recursive: true })
    }
  })

  test("skip marks event as skipped in daemon state", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-ipc-"))
    try {
      const server = await startIpcServer({
        granaryHome: dir,
        env: {},
        shutdown: () => {},
      })
      const response = await ipcRoundTrip(dir, { op: "skip", eventId: "evt-1" }) as { ok: boolean }
      expect(response.ok).toBe(true)
      const { readDaemonState } = await import("./daemon-state")
      const state = await readDaemonState(dir)
      expect(state.events["evt-1"]?.status).toBe("skipped")
      await stopIpcServer(server, dir)
    } finally {
      await rm(dir, { recursive: true })
    }
  })

  test("skip returns error when eventId missing", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-ipc-"))
    try {
      const server = await startIpcServer({
        granaryHome: dir,
        env: {},
        shutdown: () => {},
      })
      const response = await ipcRoundTrip(dir, { op: "skip" }) as { ok: boolean; error: string }
      expect(response.ok).toBe(false)
      expect(response.error).toBe("missing eventId")
      await stopIpcServer(server, dir)
    } finally {
      await rm(dir, { recursive: true })
    }
  })

  test("snooze sets snoozeUntil on event", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-ipc-"))
    try {
      const server = await startIpcServer({
        granaryHome: dir,
        env: {},
        shutdown: () => {},
      })
      const before = Date.now()
      const response = await ipcRoundTrip(dir, { op: "snooze", eventId: "evt-2", minutes: 5 }) as { ok: boolean }
      expect(response.ok).toBe(true)
      const state = await (await import("./daemon-state")).readDaemonState(dir)
      expect(state.events["evt-2"]?.status).toBe("pending")
      const snoozeTime = new Date(state.events["evt-2"]?.snoozeUntil ?? "").getTime()
      expect(snoozeTime).toBeGreaterThanOrEqual(before + 4 * 60_000)
      expect(snoozeTime).toBeLessThanOrEqual(before + 6 * 60_000)
      await stopIpcServer(server, dir)
    } finally {
      await rm(dir, { recursive: true })
    }
  })

  test("snooze defaults to 10 minutes", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-ipc-"))
    try {
      const server = await startIpcServer({
        granaryHome: dir,
        env: {},
        shutdown: () => {},
      })
      const before = Date.now()
      const response = await ipcRoundTrip(dir, { op: "snooze", eventId: "evt-3" }) as { ok: boolean }
      expect(response.ok).toBe(true)
      const state = await (await import("./daemon-state")).readDaemonState(dir)
      const snoozeTime = new Date(state.events["evt-3"]?.snoozeUntil ?? "").getTime()
      expect(snoozeTime).toBeGreaterThanOrEqual(before + 9 * 60_000)
      expect(snoozeTime).toBeLessThanOrEqual(before + 11 * 60_000)
      await stopIpcServer(server, dir)
    } finally {
      await rm(dir, { recursive: true })
    }
  })

  test("shutdown calls shutdown callback", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-ipc-"))
    let shutdownCalled = false
    try {
      const server = await startIpcServer({
        granaryHome: dir,
        env: {},
        shutdown: () => { shutdownCalled = true },
      })
      const response = await ipcRoundTrip(dir, { op: "shutdown" }) as { ok: boolean }
      expect(response.ok).toBe(true)
      expect(shutdownCalled).toBe(true)
      await stopIpcServer(server, dir)
    } finally {
      await rm(dir, { recursive: true })
    }
  })

  test("invalid request returns error", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-ipc-"))
    try {
      const server = await startIpcServer({
        granaryHome: dir,
        env: {},
        shutdown: () => {},
      })
      const response = await ipcRoundTrip(dir, { not: "a request" }) as { ok: boolean; error: string }
      expect(response.ok).toBe(false)
      expect(response.error).toBe("invalid request")
      await stopIpcServer(server, dir)
    } finally {
      await rm(dir, { recursive: true })
    }
  })
})
