import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { spawnSync } from "node:child_process"

import { FileMeetingStore } from "../storage/file-meeting-store"

describe("CLI executable", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("runs the demo process command end-to-end", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-index-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    await store.importMedia(mediaPath, { id: "m1", title: "Planning" })

    const result = spawnSync("bun", ["apps/tui/src/cli/index.ts", "process", "m1", "--demo"], {
      cwd: process.cwd(),
      env: { ...process.env, GRANARY_HOME: tempDir },
      encoding: "utf8",
    })

    expect(result.status).toBe(0)
    expect(await Bun.file(join(tempDir, "meetings", "m1", "analysis", "notes.md")).exists()).toBe(true)
  })
})
