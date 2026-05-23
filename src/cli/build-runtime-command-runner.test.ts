import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { buildDefaultRuntime } from "./build-runtime"

describe("buildDefaultRuntime command runner", () => {
  let granaryHome = ""
  afterEach(async () => {
    if (granaryHome) await rm(granaryHome, { recursive: true, force: true })
  })

  test("passes process commands to the injected shell runner", async () => {
    granaryHome = await mkdtemp(join(tmpdir(), "granary-runtime-runner-"))
    const commands: string[][] = []
    const runtime = buildDefaultRuntime({
      granaryHome,
      env: {},
      stdout: { write() {} },
      runShellCommand: async (command) => { commands.push(command) },
      runCli: async (_args, options) => {
        await options.runCommand?.(["ffmpeg", "-version"])
        return { exitCode: 0 }
      },
    })

    const result = await runtime.run(["process", "m1", "--demo"])

    expect(result.exitCode).toBe(0)
    expect(commands).toEqual([["ffmpeg", "-version"]])
  })
})
