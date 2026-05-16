import { describe, expect, test } from "bun:test"

import { createShellCommandRunner } from "./shell-command-runner"

describe("createShellCommandRunner", () => {
  test("runs shell commands and rejects failed exits", async () => {
    const calls: string[][] = []
    const runner = createShellCommandRunner({
      spawn(command) {
        calls.push(command)
        return { status: command[0] === "ok" ? 0 : 2, stderr: "failed" }
      },
    })

    await runner(["ok", "arg"])
    await expect(runner(["bad"])).rejects.toThrow("failed")
    expect(calls).toEqual([["ok", "arg"], ["bad"]])
  })
})
