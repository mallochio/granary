import { describe, expect, test } from "bun:test"

import { runMain } from "./main"

describe("runMain", () => {
  test("passes argv command arguments to the runtime and returns its exit code", async () => {
    const calls: string[][] = []

    const exitCode = await runMain({
      argv: ["bun", "granary", "process", "m1", "--demo"],
      runtime: {
        async run(args) {
          calls.push(args)
          return { exitCode: 0 }
        },
      },
    })

    expect(exitCode).toBe(0)
    expect(calls).toEqual([["process", "m1", "--demo"]])
  })
})
