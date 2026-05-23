import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { buildCaptureCommand, createCaptureSession, startCaptureSession, stopCaptureSession } from "./capture-session"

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
})
