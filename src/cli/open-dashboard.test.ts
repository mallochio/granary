import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { FileMeetingStore } from "../storage/file-meeting-store"
import { buildGranaryRuntime } from "./granary-runtime"

describe("open dashboard command", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("renders stored meetings when no meeting id is provided", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-dashboard-"))
    const firstMediaPath = join(tempDir, "planning.mp4")
    const secondMediaPath = join(tempDir, "retro.mp4")
    await Bun.write(firstMediaPath, "video")
    await Bun.write(secondMediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    await store.importMedia(firstMediaPath, { id: "m1", title: "Planning" })
    await store.importMedia(secondMediaPath, { id: "m2", title: "Retro" })
    let output = ""

    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: {},
      stdout: { write(text) { output += text }, isTTY: false },
    })
    const result = await runtime.run(["open", "--print"])

    expect(result.exitCode).toBe(0)
    expect(output).toContain("Granary")
    expect(output).toContain("Planning imported")
    expect(output).toContain("Retro imported")
  })
})
