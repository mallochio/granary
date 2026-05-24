import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { buildGranaryRuntime } from "./granary-runtime"

describe("delete command", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("deletes a meeting by id", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-delete-cli-"))
    await mkdir(join(tempDir, "meetings", "m1"), { recursive: true })
    await Bun.write(join(tempDir, "meetings", "m1", "meeting.json"), "{}")
    let output = ""
    const runtime = buildGranaryRuntime({ granaryHome: tempDir, env: {}, stdout: { write(text) { output += text } } })

    const result = await runtime.run(["delete", "m1"])

    expect(result.exitCode).toBe(0)
    expect(await Bun.file(join(tempDir, "meetings", "m1", "meeting.json")).exists()).toBe(false)
    expect(output).toContain("Deleted m1")
  })
})
