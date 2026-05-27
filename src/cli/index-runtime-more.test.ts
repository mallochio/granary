import { describe, expect, test } from "bun:test"

import { normalizeCliArgs, resolveCliRoute } from "./command-routes"
import { buildCliRuntime } from "./index-runtime"

describe("resolveCliRoute", () => {
  test("routes empty args to status", () => {
    expect(resolveCliRoute([])).toEqual({ kind: "handler", key: "status", args: [] })
  })

  test("routes open to tui mode by default", () => {
    expect(resolveCliRoute(["open", "m1"])).toEqual({
      kind: "open",
      mode: "tui",
      args: ["open", "m1"],
    })
  })

  test("routes open --print to text mode", () => {
    expect(resolveCliRoute(["open", "--print", "m1"])).toEqual({
      kind: "open",
      mode: "text",
      args: ["open", "--print", "m1"],
    })
  })

  test("normalizes speaker rename alias", () => {
    expect(normalizeCliArgs(["speaker", "rename", "m1", "s1", "Sid"])).toEqual([
      "rename-speaker",
      "m1",
      "s1",
      "Sid",
    ])
    expect(resolveCliRoute(["speaker", "rename", "m1", "s1", "Sid"])).toEqual({
      kind: "handler",
      key: "renameSpeaker",
      args: ["rename-speaker", "m1", "s1", "Sid"],
    })
  })

  test("returns unknown for unsupported commands", () => {
    expect(resolveCliRoute(["not-a-command"])).toEqual({ kind: "unknown" })
  })
})

describe("buildCliRuntime", () => {
  test("dispatches non-process commands to their handlers", async () => {
    const calls: string[] = []
    const runtime = buildCliRuntime({
      granaryHome: "/tmp/granary",
      runCli: async () => ({ exitCode: 9 }),
      openTui: async () => {
        calls.push("browse")
        return { exitCode: 0 }
      },
      openText: async () => {
        calls.push("open")
        return { exitCode: 0 }
      },
      handlers: {
        doctor: async () => {
          calls.push("doctor")
          return { exitCode: 0 }
        },
        status: async () => {
          calls.push("status")
          return { exitCode: 0 }
        },
        importMedia: async () => {
          calls.push("import")
          return { exitCode: 0 }
        },
      },
    })

    expect(await runtime.run([])).toEqual({ exitCode: 0 })
    expect(await runtime.run(["doctor"])).toEqual({ exitCode: 0 })
    expect(await runtime.run(["open"])).toEqual({ exitCode: 0 })
    expect(await runtime.run(["open", "--print"])).toEqual({ exitCode: 0 })
    expect(await runtime.run(["import", "meeting.mp4"])).toEqual({ exitCode: 0 })
    expect(calls).toEqual(["status", "doctor", "browse", "open", "import"])
  })

  test("routes daemon and skip commands", async () => {
    const calls: string[] = []
    const runtime = buildCliRuntime({
      granaryHome: "/tmp/granary",
      runCli: async () => ({ exitCode: 0 }),
      handlers: {
        daemon: async () => {
          calls.push("daemon")
          return { exitCode: 0 }
        },
        skip: async () => {
          calls.push("skip")
          return { exitCode: 0 }
        },
        snooze: async () => {
          calls.push("snooze")
          return { exitCode: 0 }
        },
      },
    })

    await runtime.run(["daemon", "run"])
    await runtime.run(["skip", "evt-1"])
    await runtime.run(["snooze", "evt-1", "5"])
    expect(calls).toEqual(["daemon", "skip", "snooze"])
  })

  test("dispatches top-level help", async () => {
    const calls: string[] = []
    const runtime = buildCliRuntime({
      granaryHome: "/tmp/granary",
      runCli: async () => ({ exitCode: 0 }),
      help: async () => {
        calls.push("help")
        return { exitCode: 0 }
      },
    })
    expect(await runtime.run(["--help"])).toEqual({ exitCode: 0 })
    expect(await runtime.run(["-h"])).toEqual({ exitCode: 0 })
    expect(await runtime.run(["help"])).toEqual({ exitCode: 0 })
    expect(calls).toEqual(["help", "help", "help"])
  })

  test("returns exit code 1 for unknown commands", async () => {
    const runtime = buildCliRuntime({
      granaryHome: "/tmp/granary",
      runCli: async () => ({ exitCode: 0 }),
    })
    expect(await runtime.run(["unknown-command"])).toEqual({ exitCode: 1 })
  })
})
