import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { FileMeetingStore } from "./file-meeting-store"

describe("FileMeetingStore list", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("lists meetings from meeting indexes", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-list-"))
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    const media = join(tempDir, "a.mp4")
    await Bun.write(media, "video")
    await store.importMedia(media, { id: "m1", title: "Planning" })

    expect((await store.listMeetings()).map((meeting) => meeting.title)).toEqual(["Planning"])
  })
})
