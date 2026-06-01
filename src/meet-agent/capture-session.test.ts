import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { activeProcesses, buildCaptureCommand, createCaptureSession, startCaptureSession, stopCaptureSession } from "./capture-session"

describe("capture session", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
  })

  test("builds ffmpeg command for audio capture", () => {
    const command = buildCaptureCommand({
      outputPath: "/tmp/out.wav",
      platform: "darwin",
      includeVideo: false,
    })
    expect(command[0]).toBe("ffmpeg")
    expect(command.join(" ")).toContain("avfoundation")
  })

  test("start and stop writes capture metadata", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-capture-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })

    const session = createCaptureSession({
      meetingId: "m1",
      meetingPath,
      title: "Standup",
      platform: "linux",
      includeVideo: false,
    })

    await startCaptureSession(session, async () => {})
    const result = await stopCaptureSession(session.id, { meetingPath, endedAt: "2026-01-01T00:00:00.000Z" })
    expect(result.capture.title).toBe("Standup")
    const meta = await Bun.file(join(meetingPath, "capture.json")).json() as { title: string }
    expect(meta.title).toBe("Standup")
  })

  test("handles spawn error (missing ffmpeg) and resolves immediately on stop", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-capture-err-"))
    const meetingPath = join(tempDir, "m2")
    await mkdir(join(meetingPath, "media"), { recursive: true })

    const session = createCaptureSession({
      meetingId: "m2",
      meetingPath,
      title: "Standup Error Test",
      platform: process.platform,
      includeVideo: false,
    })

    const originalPath = process.env.PATH
    process.env.PATH = ""

    try {
      await startCaptureSession(session)
      await new Promise((resolve) => setTimeout(resolve, 50))
      
      const start = Date.now()
      const result = await stopCaptureSession(session.id, { meetingPath, endedAt: "2026-01-01T00:00:00.000Z" })
      const elapsed = Date.now() - start
      
      expect(elapsed).toBeLessThan(1000)
      expect(result.capture.title).toBe("Standup Error Test")
    } finally {
      process.env.PATH = originalPath
    }
  })

  test("recovers capture session from active-capture.json when missing from memory", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-capture-recover-"))
    const meetingPath = join(tempDir, "meetings", "m3")
    await mkdir(join(meetingPath, "media"), { recursive: true })

    const activeCapturePath = join(tempDir, "active-capture.json")
    await Bun.write(activeCapturePath, JSON.stringify({
      meetingId: "m3",
      sessionId: "m3-12345",
      title: "Recovered standup",
      startedAt: "2026-01-01T00:00:00.000Z",
    }))

    const result = await stopCaptureSession("m3-12345", { meetingPath, endedAt: "2026-01-01T00:05:00.000Z" })
    expect(result.capture.title).toBe("Recovered standup")
    expect(result.capture.startedAt).toBe("2026-01-01T00:00:00.000Z")
  })

  test("kills all active processes on process exit", () => {
    let killed = false
    const mockChild = {
      exitCode: null,
      signalCode: null,
      on: () => {},
      kill: (signal: string) => {
        if (signal === "SIGKILL") killed = true
      },
    } as import("node:child_process").ChildProcess

    activeProcesses.set("m4-session", mockChild)

    const exitListeners = process.listeners("exit")
    for (const listener of exitListeners) {
      // Trigger the listener
      listener(0)
    }

    expect(killed).toBe(true)
    activeProcesses.delete("m4-session")
  })
})
