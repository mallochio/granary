import { describe, expect, test } from "bun:test"

import { buildDefaultRuntime } from "./build-runtime"

describe("buildDefaultRuntime command runner", () => {
  test("passes process commands to the injected shell runner", async () => {
    const commands: string[][] = []
    const runtime = buildDefaultRuntime({
      granaryHome: "/tmp/granary",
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
