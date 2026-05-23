import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { buildMinimalRuntime } from "./minimal-runtime"
import { FileMeetingStore } from "../storage/file-meeting-store"

describe("open unprocessed meeting command", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("renders a helpful imported meeting state instead of requiring artifacts", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-open-imported-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    await store.importMedia(mediaPath, { id: "m1", title: "Planning" })
    let output = ""

    const runtime = buildMinimalRuntime({
      granaryHome: tempDir,
      env: {},
      stdout: { write(text) { output += text }, isTTY: false },
    })
    const result = await runtime.run(["open", "m1", "--print"])

    expect(result.exitCode).toBe(0)
    expect(output).toContain("Planning")
    expect(output).toContain("imported")
    expect(output).toContain("process m1 --demo")
  })
})
