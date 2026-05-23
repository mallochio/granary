import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { runConfig, runRecord } from "./granary-extended-commands"

describe("granary extended commands", () => {
  let tempDir = ""
  let output = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
    tempDir = ""
    output = ""
  })

  test("config set and get", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-config-"))
    const ctx = { granaryHome: tempDir, env: {}, stdout: { write(t: string) { output += t } } }
    expect((await runConfig(ctx, ["config", "set", "llm.model", "demo"])).exitCode).toBe(0)
    output = ""
    expect((await runConfig(ctx, ["config", "get", "llm.model"])).exitCode).toBe(0)
    expect(output.trim()).toBe("demo")
  })

  test("record on non-darwin exits with guidance", async () => {
    if (process.platform === "darwin") return
    tempDir = await mkdtemp(join(tmpdir(), "granary-record-"))
    const result = await runRecord(
      { granaryHome: tempDir, env: {}, stdout: { write(t: string) { output += t } } },
      ["record"],
    )
    expect(result.exitCode).toBe(1)
    expect(output).toContain("macOS")
  })
})
