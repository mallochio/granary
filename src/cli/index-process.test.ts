import { describe, expect, test } from "bun:test"

import { buildCliRuntime } from "./index-runtime"

describe("buildCliRuntime", () => {
  test("dispatches process commands through runCli", async () => {
    const calls: string[][] = []
    const runtime = buildCliRuntime({
      granaryHome: "/tmp/granary",
      runCli: async (args) => {
        calls.push(args)
        return { exitCode: 0 }
      },
    })

    const result = await runtime.run(["process", "m1", "--demo"])

    expect(result.exitCode).toBe(0)
    expect(calls).toEqual([["process", "m1", "--demo"]])
  })
})
