import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { spawnSync } from "node:child_process"

import { FileMeetingStore } from "../storage/file-meeting-store"

describe("CLI demo workflow", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("processes and opens a demo meeting through the executable", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-demo-open-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    await store.importMedia(mediaPath, { id: "m1", title: "Demo Planning" })
    const env = { ...process.env, GRANARY_HOME: tempDir }

    const processed = spawnSync("bun", ["apps/tui/src/cli/index.ts", "process", "m1", "--demo"], { cwd: process.cwd(), env, encoding: "utf8" })
    const opened = spawnSync("bun", ["apps/tui/src/cli/index.ts", "open", "m1"], { cwd: process.cwd(), env, encoding: "utf8" })

    expect(processed.status).toBe(0)
    expect(opened.status).toBe(0)
    expect(opened.stdout).toContain("Demo Planning")
    expect(opened.stdout).toContain("Demo transcript")
    expect(opened.stdout).toContain("Demo summary")
  })
})
