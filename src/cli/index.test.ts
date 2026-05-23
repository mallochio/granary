import { describe, expect, test } from "bun:test"

import { parseCli } from "./parse-cli"

describe("parseCli", () => {
  test("parses process command with meeting id", () => {
    expect(parseCli(["process", "m1"])).toEqual({ command: "process", meetingId: "m1" })
  })
})
