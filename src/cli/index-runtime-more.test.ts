import { describe, expect, test } from "bun:test"

import { buildCliRuntime } from "./index-runtime"

describe("buildCliRuntime", () => {
  test("dispatches non-process commands to their handlers", async () => {
    const calls: string[] = []
    const runtime = buildCliRuntime({
      granaryHome: "/tmp/granary",
      runCli: async () => ({ exitCode: 9 }),
      doctor: async () => {
        calls.push("doctor")
        return { exitCode: 0 }
      },
      status: async () => {
        calls.push("status")
        return { exitCode: 0 }
      },
      browse: async () => {
        calls.push("browse")
        return { exitCode: 0 }
      },
      open: async () => {
        calls.push("open")
        return { exitCode: 0 }
      },
      importMedia: async () => {
        calls.push("import")
        return { exitCode: 0 }
      },
    })

    expect(await runtime.run([])).toEqual({ exitCode: 0 })
    expect(await runtime.run(["doctor"])).toEqual({ exitCode: 0 })
    expect(await runtime.run(["open"])).toEqual({ exitCode: 0 })
    expect(await runtime.run(["open", "--print"])).toEqual({ exitCode: 0 })
    expect(await runtime.run(["import", "meeting.mp4"])).toEqual({ exitCode: 0 })
    expect(calls).toEqual(["status", "doctor", "browse", "open", "import"])
  })
})
