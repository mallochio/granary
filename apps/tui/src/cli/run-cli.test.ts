import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { runCli } from "./run-cli"
import { FileMeetingStore } from "../storage/file-meeting-store"

describe("runCli", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("processes a meeting with demo providers and writes notes", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-cli-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    await store.importMedia(mediaPath, { id: "m1", title: "Planning" })

    const result = await runCli(["process", "m1", "--demo"], { granaryHome: tempDir })

    expect(result.exitCode).toBe(0)
    expect(await Bun.file(join(tempDir, "meetings", "m1", "analysis", "notes.md")).text()).toContain("Demo summary")
  })
})
