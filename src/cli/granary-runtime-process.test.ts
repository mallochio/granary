import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { FileMeetingStore } from "../storage/file-meeting-store"
import { buildGranaryRuntime } from "./granary-runtime"

describe("buildGranaryRuntime process", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("runs the demo process command through the default runtime", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-runtime-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    await store.importMedia(mediaPath, { id: "m1", title: "Planning" })

    const runtime = buildGranaryRuntime({ granaryHome: tempDir, env: {}, stdout: { write() {} } })
    const result = await runtime.run(["process", "m1", "--demo"])

    expect(result.exitCode).toBe(0)
    expect(await Bun.file(join(tempDir, "meetings", "m1", "analysis", "notes.md")).exists()).toBe(true)
  })
})
