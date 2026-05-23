import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { FileMeetingStore } from "../storage/file-meeting-store"
import { runCli } from "./run-cli"

describe("runCli command runner", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("passes process pipeline commands to an injected runner", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-runner-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    await store.importMedia(mediaPath, { id: "m1", title: "Planning" })
    const commands: string[][] = []

    const result = await runCli(["process", "m1", "--demo"], {
      granaryHome: tempDir,
      runCommand: async (command) => { commands.push(command) },
    })

    expect(result.exitCode).toBe(0)
    expect(commands.length).toBeGreaterThan(0)
    expect(commands[0][0]).toBe("ffmpeg")
  })
})
