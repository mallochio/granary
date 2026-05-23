import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { finalizeCapturedMeeting } from "./finish-capture"

describe("finalizeCapturedMeeting", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
  })

  test("copies capture file to original media path for import pipeline", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-finish-"))
    const meetingPath = join(tempDir, "m1")
    const mediaPath = join(meetingPath, "media")
    await mkdir(mediaPath, { recursive: true })
    await Bun.write(join(mediaPath, "capture.wav"), "audio")
    await Bun.write(join(meetingPath, "capture.json"), JSON.stringify({
      title: "Sync",
      startedAt: "t0",
      endedAt: "t1",
      outputPath: join(mediaPath, "capture.wav"),
    }))

    const result = await finalizeCapturedMeeting({ meetingPath, mediaKind: "audio" })
    expect(result.originalMediaPath).toContain("original.wav")
    expect(await Bun.file(join(mediaPath, "original.wav")).exists()).toBe(true)
  })
})
