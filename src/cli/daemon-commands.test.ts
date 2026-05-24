import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { runStatusCommand } from "./daemon-commands"

describe("runStatusCommand", () => {
  let tempDir = ""
  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
  })

  test("shows calendar error, auto-record mode, and TUI hint when daemon stopped", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-status-"))
    await mkdir(tempDir, { recursive: true })
    await Bun.write(join(tempDir, "config.json"), JSON.stringify({ daemon: { autoRecord: "prompt" } }))
    await Bun.write(
      join(tempDir, "daemon-state.json"),
      JSON.stringify({ events: {}, lastCalendarError: "Calendar fetch failed: 403" }),
    )

    let output = ""
    await runStatusCommand({
      granaryHome: tempDir,
      stdout: { write(text) { output += text } },
    })

    expect(output).toContain("daemon: stopped")
    expect(output).toContain("auto-record: prompt")
    expect(output).toContain("calendar: not configured")
    expect(output).toContain("calendar-error: Calendar fetch failed: 403")
    expect(output).toMatch(/hint: granary daemon (install|run)/)
    expect(output).toContain("granary chat --tui")
  })
})
