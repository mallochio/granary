import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { FileMeetingStore } from "./file-meeting-store"

describe("FileMeetingStore ffprobe", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("stores durationMs from injected ffprobe runner", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-ffprobe-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "video")

    const store = new FileMeetingStore(join(tempDir, "meetings"), async () => ({
      durationMs: 125_000,
      formatName: "mp4",
    }))
    const meeting = await store.importMedia(mediaPath, { id: "m1", title: "Demo" })
    expect(meeting.durationMs).toBe(125_000)
  })
})
