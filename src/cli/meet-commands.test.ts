import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { getActiveMeetSession } from "../meet-agent/active-meet-store"
import { runMeetCommand } from "./meet-commands"

describe("meet commands", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
  })

  test("start and stop creates meeting shell with capture metadata", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-meet-cli-"))
    const writes: string[] = []

    const start = await runMeetCommand({
      granaryHome: tempDir,
      env: {},
      args: ["meet", "start", "Standup"],
      stdout: { write: (text) => { writes.push(text) } },
      runCommand: async (command) => {
        const outputPath = command[command.length - 1]
        if (typeof outputPath === "string" && outputPath.includes("capture.")) {
          await Bun.write(outputPath, "audio")
        }
      },
      platform: "linux",
    })
    expect(start.exitCode).toBe(0)

    const stop = await runMeetCommand({
      granaryHome: tempDir,
      env: {},
      args: ["meet", "stop"],
      stdout: { write: (text) => { writes.push(text) } },
      runCommand: async () => {},
      platform: "linux",
      autoProcess: false,
    })
    expect(stop.exitCode).toBe(0)
    expect(writes.some((line) => line.includes("Stopped capture"))).toBe(true)
  })

  test("stop handles finalization failure gracefully and clears active state", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-meet-cli-fail-"))
    const writes: string[] = []

    const start = await runMeetCommand({
      granaryHome: tempDir,
      env: {},
      args: ["meet", "start", "Standup"],
      stdout: { write: (text) => { writes.push(text) } },
      runCommand: async () => {},
      platform: "linux",
    })
    expect(start.exitCode).toBe(0)

    await expect(runMeetCommand({
      granaryHome: tempDir,
      env: {},
      args: ["meet", "stop"],
      stdout: { write: (text) => { writes.push(text) } },
      runCommand: async () => {},
      platform: "linux",
      autoProcess: false,
    })).rejects.toThrow("finalization failed")

    expect(getActiveMeetSession()).toBeUndefined()
  })
})
