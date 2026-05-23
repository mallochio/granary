import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { buildDefaultRuntime } from "./build-runtime"
import { FileMeetingStore } from "../storage/file-meeting-store"
import type { TuiModel } from "../tui/open-tui-app"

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

    const runtime = buildDefaultRuntime({ granaryHome: tempDir, env: {}, stdout: { write(text) { output += text } } })
    const result = await runtime.run(["open", "m1"])

    expect(result.exitCode).toBe(0)
    expect(output).toContain("Planning")
    expect(output).toContain("imported")
    expect(output).toContain("process m1 --demo")
  })

  test("renders helpful state through injected TUI renderer when provided", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-open-imported-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    await store.importMedia(mediaPath, { id: "m1", title: "Planning" })
    let output = ""
    let capturedModel: TuiModel | undefined

    const runtime = buildDefaultRuntime({ 
      granaryHome: tempDir, 
      env: {}, 
      stdout: { write(text) { output += text } },
      renderTui(model) { capturedModel = model }
    })
    
    const result = await runtime.run(["open", "m1"])

    expect(result.exitCode).toBe(0)
    expect(capturedModel?.title).toBe("Planning")
    const lines = capturedModel?.panes.flatMap((pane) => pane.lines).join(" ") ?? ""
    expect(lines).toContain("imported")
    expect(lines).toContain("process m1 --demo")
    expect(output).toBe("") // should route through renderTui
  })
})
