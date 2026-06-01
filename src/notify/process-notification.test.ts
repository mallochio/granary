import { describe, expect, test } from "bun:test"
import type { ChildProcess } from "node:child_process"

import { notifyProcessingComplete } from "./process-notification"

describe("notifyProcessingComplete", () => {
  test("spawns osascript with a success notification on darwin", () => {
    const spawnCalls: Array<{ cmd: string; args: string[]; options: unknown }> = []
    const mockChild = {
      on: () => mockChild,
      unref: () => {},
    }

    notifyProcessingComplete(
      {
        title: "Planning",
        meetingId: "m1",
        granaryHome: "/Users/me/.granary",
        success: true,
      },
      {
        platform: "darwin",
        spawn: (cmd, args, options) => {
          spawnCalls.push({ cmd, args, options })
          return mockChild as ChildProcess
        },
        log: () => {},
      },
    )

    expect(spawnCalls).toHaveLength(1)
    expect(spawnCalls[0]?.cmd).toBe("osascript")
    expect(spawnCalls[0]?.args).toEqual([
      "-e",
      'display notification "Processing complete" with title "Granary" subtitle "Planning"',
    ])
    expect(spawnCalls[0]?.options).toEqual({ detached: true, stdio: "ignore" })
  })

  test("spawns osascript with a failure notification on darwin", () => {
    const spawnCalls: string[][] = []
    const mockChild = {
      on: () => mockChild,
      unref: () => {},
    }

    notifyProcessingComplete(
      {
        title: "Planning",
        meetingId: "m1",
        granaryHome: "/Users/me/.granary",
        success: false,
        errorMessage: "transcription failed",
      },
      {
        platform: "darwin",
        spawn: (_cmd, args) => {
          spawnCalls.push(args)
          return mockChild as ChildProcess
        },
        log: () => {},
      },
    )

    expect(spawnCalls[0]?.[1]).toBe(
      'display notification "Processing failed: transcription failed" with title "Granary" subtitle "Planning"',
    )
  })

  test("escapes quotes in applescript strings", () => {
    const spawnCalls: string[][] = []
    const mockChild = {
      on: () => mockChild,
      unref: () => {},
    }

    notifyProcessingComplete(
      {
        title: 'Team "Sync"',
        meetingId: "m1",
        granaryHome: "/Users/me/.granary",
        success: false,
        errorMessage: 'bad "input"',
      },
      {
        platform: "darwin",
        spawn: (_cmd, args) => {
          spawnCalls.push(args)
          return mockChild as ChildProcess
        },
        log: () => {},
      },
    )

    expect(spawnCalls[0]?.[1]).toContain('subtitle "Team \\"Sync\\""')
    expect(spawnCalls[0]?.[1]).toContain('Processing failed: bad \\"input\\"')
  })

  test("logs one line on linux without throwing", () => {
    const lines: string[] = []

    notifyProcessingComplete(
      {
        title: "Planning",
        meetingId: "m1",
        granaryHome: "/home/me/.granary",
        success: true,
      },
      {
        platform: "linux",
        spawn: () => {
          throw new Error("should not spawn on linux")
        },
        log: (line) => lines.push(line),
      },
    )

    expect(lines).toEqual(["[granary] m1 (Planning) processing complete — /home/me/.granary"])
  })

  test("logs failure on non-darwin platforms", () => {
    const lines: string[] = []

    notifyProcessingComplete(
      {
        title: "Planning",
        meetingId: "m1",
        granaryHome: "/home/me/.granary",
        success: false,
        errorMessage: "boom",
      },
      {
        platform: "linux",
        log: (line) => lines.push(line),
      },
    )

    expect(lines).toEqual(["[granary] m1 (Planning) processing failed — /home/me/.granary"])
  })

  test("does not throw when osascript spawn fails on darwin", () => {
    expect(() =>
      notifyProcessingComplete(
        {
          title: "Planning",
          meetingId: "m1",
          granaryHome: "/Users/me/.granary",
          success: true,
        },
        {
          platform: "darwin",
          spawn: () => {
            throw new Error("osascript missing")
          },
          log: () => {},
        },
      ),
    ).not.toThrow()
  })
})
