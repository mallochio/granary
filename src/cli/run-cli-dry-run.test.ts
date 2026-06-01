import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { FileMeetingStore } from "../storage/file-meeting-store"
import { runCli } from "./run-cli"

describe("runCli dry run", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("returns success without creating analysis artifacts", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-cli-dry-run-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    await store.importMedia(mediaPath, { id: "m1", title: "Planning" })

    const originalWrite = process.stdout.write.bind(process.stdout)
    const output: string[] = []
    process.stdout.write = ((chunk: string | Uint8Array) => {
      output.push(typeof chunk === "string" ? chunk : new TextDecoder().decode(chunk))
      return true
    }) as typeof process.stdout.write

    try {
      const result = await runCli(["process", "m1", "--dry-run"], { granaryHome: tempDir })
      expect(result.exitCode).toBe(0)
      expect(output.join("")).toContain("Dry run: m1")
      expect(await Bun.file(join(tempDir, "meetings", "m1", "analysis", "notes.md")).exists()).toBe(false)
    } finally {
      process.stdout.write = originalWrite
    }
  })
})
