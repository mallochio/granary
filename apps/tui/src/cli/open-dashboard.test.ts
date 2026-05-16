import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { buildDefaultRuntime } from "./build-runtime"
import { FileMeetingStore } from "../storage/file-meeting-store"
import type { TuiModel } from "../tui/open-tui-app"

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

    const runtime = buildDefaultRuntime({ granaryHome: tempDir, env: {}, stdout: { write(text) { output += text } } })
    const result = await runtime.run(["open"])

    expect(result.exitCode).toBe(0)
    expect(output).toContain("Granary")
    expect(output).toContain("Planning imported")
    expect(output).toContain("Retro imported")
  })

  test("renders model through injected TUI renderer when provided", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-dashboard-"))
    const mediaPath = join(tempDir, "planning.mp4")
    await Bun.write(mediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    await store.importMedia(mediaPath, { id: "m1", title: "Planning" })
    
    let capturedModel: TuiModel | undefined
    let output = ""

    const runtime = buildDefaultRuntime({ 
      granaryHome: tempDir, 
      env: {}, 
      stdout: { write(text) { output += text } },
      renderTui(model) { capturedModel = model }
    })
    
    const result = await runtime.run(["open"])

    expect(result.exitCode).toBe(0)
    expect(capturedModel?.title).toBe("Granary")
    expect(capturedModel?.panes[0].lines.join("")).toContain("Planning imported")
    expect(output).toBe("") // Should not write to stdout when renderTui is used
  })
})
