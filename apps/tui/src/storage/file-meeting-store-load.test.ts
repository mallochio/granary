import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { FileMeetingStore } from "./file-meeting-store"

describe("FileMeetingStore.loadMeeting", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("loads a meeting index by id", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-store-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    await store.importMedia(mediaPath, { id: "m1", title: "Planning" })

    const meeting = await store.loadMeeting("m1")

    expect(meeting.id).toBe("m1")
    expect(meeting.title).toBe("Planning")
  })
})
