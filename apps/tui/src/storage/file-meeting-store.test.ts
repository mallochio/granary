import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { FileMeetingStore } from "./file-meeting-store"

describe("FileMeetingStore", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
  })

  test("imports a media file as a meeting directory with an index", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-store-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "fake video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))

    const meeting = await store.importMedia(mediaPath, { id: "m1", title: "Planning" })

    expect(meeting.title).toBe("Planning")
    expect(await Bun.file(join(tempDir, "meetings", "m1", "meeting.json")).exists()).toBe(true)
    expect(await Bun.file(join(tempDir, "meetings", "m1", "media", "original.mp4")).exists()).toBe(true)
  })
})
